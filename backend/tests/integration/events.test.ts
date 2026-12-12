import request from 'supertest';
import { beforeEach, afterAll, describe, it, expect } from 'vitest';
import { createApp } from '../../src/app';
import { prisma, disconnectDatabase } from '../../src/config/database';
import { resetDatabase } from '../helpers/testDb';
import { hashPassword } from '../../src/modules/auth/password';

describe('Event Management API (Integration)', () => {
  const app = createApp();
  let adminToken: string;
  let userToken: string;
  let regularUserId: string;

  const baseEventPayload = {
    eventCode: 'CONCERT-001',
    name: 'Live Music Concert',
    description: 'A live music event',
    venue: 'Ahmedabad Arena',
    category: 'concert',
    startsAt: '2027-03-20T18:00:00.000Z',
    endsAt: '2027-03-20T22:00:00.000Z',
    ticketPrice: '1500.00',
    totalSeats: 500
  };

  beforeEach(async () => {
    await resetDatabase();

    const adminPasswordHash = await hashPassword('AdminPassword123');
    await prisma.user.create({
      data: {
        name: 'Admin User',
        email: 'admin@example.com',
        passwordHash: adminPasswordHash,
        role: 'ADMIN'
      }
    });

    const adminLogin = await request(app).post('/api/auth/login').send({
      email: 'admin@example.com',
      password: 'AdminPassword123'
    });
    adminToken = adminLogin.body.data.accessToken as string;

    const userRegister = await request(app).post('/api/auth/register').send({
      name: 'Regular User',
      email: 'user@example.com',
      password: 'UserPassword123'
    });
    userToken = userRegister.body.data.accessToken as string;
    regularUserId = userRegister.body.data.user.id as string;
  });

  afterAll(async () => {
    await disconnectDatabase();
  });

  describe('POST /api/events', () => {
    it('allows ADMIN to create an event', async () => {
      const res = await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${adminToken}`)
        .send(baseEventPayload);

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data).toMatchObject({
        eventCode: 'CONCERT-001',
        name: 'Live Music Concert',
        venue: 'Ahmedabad Arena',
        category: 'concert',
        ticketPrice: '1500.00',
        totalSeats: 500,
        availableSeats: 500,
        status: 'ACTIVE'
      });
      expect(res.body.data.id).toBeDefined();
    });

    it('forbids regular USER from creating an event', async () => {
      const res = await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${userToken}`)
        .send(baseEventPayload);

      expect(res.status).toBe(403);
      expect(res.body.code).toBe('FORBIDDEN');
    });

    it('rejects duplicate eventCode with 409', async () => {
      await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${adminToken}`)
        .send(baseEventPayload);

      const res = await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${adminToken}`)
        .send(baseEventPayload);

      expect(res.status).toBe(409);
      expect(res.body.code).toBe('EVENT_CODE_ALREADY_EXISTS');
    });

    it('rejects event with invalid dates (endsAt <= startsAt)', async () => {
      const res = await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          ...baseEventPayload,
          endsAt: '2027-03-20T17:00:00.000Z'
        });

      expect(res.status).toBe(400);
      expect(res.body.code).toBe('VALIDATION_ERROR');
    });

    it('rejects invalid ticket price with 400', async () => {
      const res = await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          ...baseEventPayload,
          ticketPrice: '-10.00'
        });

      expect(res.status).toBe(400);
      expect(res.body.code).toBe('VALIDATION_ERROR');
    });

    it('rejects negative inventory with 400', async () => {
      const res = await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          ...baseEventPayload,
          totalSeats: -1
        });

      expect(res.status).toBe(400);
      expect(res.body.code).toBe('VALIDATION_ERROR');
    });
  });

  describe('GET /api/events and GET /api/events/:id', () => {
    it('lists only upcoming ACTIVE events', async () => {
      // Create upcoming event
      await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${adminToken}`)
        .send(baseEventPayload);

      // Create past event directly in DB
      await prisma.event.create({
        data: {
          eventCode: 'PAST-001',
          name: 'Past Event',
          description: 'Already happened',
          venue: 'Old Venue',
          category: 'concert',
          startsAt: new Date('2020-01-01T18:00:00.000Z'),
          endsAt: new Date('2020-01-01T21:00:00.000Z'),
          ticketPrice: '500.00',
          totalSeats: 100,
          availableSeats: 100,
          status: 'ACTIVE'
        }
      });

      const res = await request(app).get('/api/events');

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data).toHaveLength(1);
      expect(res.body.data[0].eventCode).toBe('CONCERT-001');
    });

    it('returns event details by id and 404 when not found', async () => {
      const created = await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${adminToken}`)
        .send(baseEventPayload);

      const eventId = created.body.data.id as string;

      const foundRes = await request(app).get(`/api/events/${eventId}`);
      expect(foundRes.status).toBe(200);
      expect(foundRes.body.data.id).toBe(eventId);

      const missingRes = await request(app).get(
        '/api/events/00000000-0000-0000-0000-000000000000'
      );
      expect(missingRes.status).toBe(404);
      expect(missingRes.body.code).toBe('EVENT_NOT_FOUND');
    });
  });

  describe('PUT /api/events/:id', () => {
    it('allows ADMIN to update event and rejects duplicate eventCode', async () => {
      const first = await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${adminToken}`)
        .send(baseEventPayload);

      const second = await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          ...baseEventPayload,
          eventCode: 'CONCERT-002',
          name: 'Second Concert'
        });

      const firstId = first.body.data.id as string;
      const secondId = second.body.data.id as string;

      const updateRes = await request(app)
        .put(`/api/events/${firstId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ name: 'Updated Live Concert', ticketPrice: '1800.00' });

      expect(updateRes.status).toBe(200);
      expect(updateRes.body.data.name).toBe('Updated Live Concert');
      expect(updateRes.body.data.ticketPrice).toBe('1800.00');

      const dupCodeRes = await request(app)
        .put(`/api/events/${secondId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ eventCode: 'CONCERT-001' });

      expect(dupCodeRes.status).toBe(409);
      expect(dupCodeRes.body.code).toBe('EVENT_CODE_ALREADY_EXISTS');
    });

    it('returns 404 when updating non-existent event', async () => {
      const res = await request(app)
        .put('/api/events/00000000-0000-0000-0000-000000000000')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ name: 'Does Not Exist' });

      expect(res.status).toBe(404);
      expect(res.body.code).toBe('EVENT_NOT_FOUND');
    });
  });

  describe('DELETE /api/events/:id', () => {
    it('hard-deletes an event with no bookings', async () => {
      const created = await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${adminToken}`)
        .send(baseEventPayload);

      const eventId = created.body.data.id as string;

      const delRes = await request(app)
        .delete(`/api/events/${eventId}`)
        .set('Authorization', `Bearer ${adminToken}`);

      expect(delRes.status).toBe(200);
      const dbEvent = await prisma.event.findUnique({ where: { id: eventId } });
      expect(dbEvent).toBeNull();
    });

    it('soft-deletes an event that has existing bookings to preserve booking history', async () => {
      const created = await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${adminToken}`)
        .send(baseEventPayload);

      const eventId = created.body.data.id as string;

      await prisma.booking.create({
        data: {
          bookingReference: 'BK-TEST-001',
          userId: regularUserId,
          eventId,
          ticketQuantity: 2,
          unitPriceAtBooking: '1500.00',
          totalPrice: '3000.00',
          status: 'CONFIRMED'
        }
      });

      const delRes = await request(app)
        .delete(`/api/events/${eventId}`)
        .set('Authorization', `Bearer ${adminToken}`);

      expect(delRes.status).toBe(200);
      expect(delRes.body.data.softDeleted).toBe(true);

      // Record still exists in DB for booking history, but is marked DELETED
      const dbEvent = await prisma.event.findUnique({ where: { id: eventId } });
      expect(dbEvent).not.toBeNull();
      expect(dbEvent?.status).toBe('DELETED');

      // Does not show up in upcoming events list or GET /api/events/:id
      const listRes = await request(app).get('/api/events');
      expect(listRes.body.data).toHaveLength(0);

      const detailRes = await request(app).get(`/api/events/${eventId}`);
      expect(detailRes.status).toBe(404);
    });
  });
});
