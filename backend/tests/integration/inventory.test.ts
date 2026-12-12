import request from 'supertest';
import { beforeEach, afterAll, describe, it, expect } from 'vitest';
import { createApp } from '../../src/app';
import { prisma, disconnectDatabase } from '../../src/config/database';
import { resetDatabase } from '../helpers/testDb';
import { hashPassword } from '../../src/modules/auth/password';

describe('Inventory Management API (Integration)', () => {
  const app = createApp();
  let adminToken: string;
  let userToken: string;
  let eventId: string;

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

    const eventRes = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        eventCode: 'INV-001',
        name: 'Inventory Test Event',
        description: 'Testing seat additions',
        venue: 'Test Venue',
        category: 'concert',
        startsAt: '2027-06-01T18:00:00.000Z',
        endsAt: '2027-06-01T21:00:00.000Z',
        ticketPrice: '1000.00',
        totalSeats: 100
      });
    eventId = eventRes.body.data.id as string;
  });

  afterAll(async () => {
    await disconnectDatabase();
  });

  it('allows ADMIN to add seats and increases totalSeats and availableSeats', async () => {
    const res = await request(app)
      .post(`/api/events/${eventId}/add-seats`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ seats: 50 });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.totalSeats).toBe(150);
    expect(res.body.data.availableSeats).toBe(150);

    const dbEvent = await prisma.event.findUnique({ where: { id: eventId } });
    expect(dbEvent?.totalSeats).toBe(150);
    expect(dbEvent?.availableSeats).toBe(150);
  });

  it('forbids regular USER from adding seats', async () => {
    const res = await request(app)
      .post(`/api/events/${eventId}/add-seats`)
      .set('Authorization', `Bearer ${userToken}`)
      .send({ seats: 25 });

    expect(res.status).toBe(403);
    expect(res.body.code).toBe('FORBIDDEN');
  });

  it('rejects unauthenticated requests with 401', async () => {
    const res = await request(app)
      .post(`/api/events/${eventId}/add-seats`)
      .send({ seats: 25 });

    expect(res.status).toBe(401);
    expect(res.body.code).toBe('UNAUTHENTICATED');
  });

  it('rejects invalid seat quantities with 400', async () => {
    const zeroRes = await request(app)
      .post(`/api/events/${eventId}/add-seats`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ seats: 0 });
    expect(zeroRes.status).toBe(400);
    expect(zeroRes.body.code).toBe('VALIDATION_ERROR');

    const negativeRes = await request(app)
      .post(`/api/events/${eventId}/add-seats`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ seats: -10 });
    expect(negativeRes.status).toBe(400);

    const decimalRes = await request(app)
      .post(`/api/events/${eventId}/add-seats`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ seats: 5.5 });
    expect(decimalRes.status).toBe(400);
  });

  it('returns 404 when event does not exist', async () => {
    const res = await request(app)
      .post('/api/events/00000000-0000-0000-0000-000000000000/add-seats')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ seats: 10 });

    expect(res.status).toBe(404);
    expect(res.body.code).toBe('EVENT_NOT_FOUND');
  });

  it('handles concurrent seat additions atomically without lost updates', async () => {
    const requests = Array.from({ length: 5 }, () =>
      request(app)
        .post(`/api/events/${eventId}/add-seats`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ seats: 20 })
    );

    const responses = await Promise.all(requests);
    for (const res of responses) {
      expect(res.status).toBe(200);
    }

    const dbEvent = await prisma.event.findUnique({ where: { id: eventId } });
    expect(dbEvent?.totalSeats).toBe(200);
    expect(dbEvent?.availableSeats).toBe(200);
  });
});
