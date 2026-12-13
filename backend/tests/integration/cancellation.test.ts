import request from 'supertest';
import { beforeEach, afterAll, describe, it, expect, vi } from 'vitest';
import { createApp } from '../../src/app';
import { prisma, disconnectDatabase } from '../../src/config/database';
import { resetDatabase } from '../helpers/testDb';
import { hashPassword } from '../../src/modules/auth/password';

describe('Booking Cancellation & My Bookings API (Integration)', () => {
  const app = createApp();
  let adminToken: string;
  let user1Token: string;
  let user1Id: string;
  let user2Token: string;

  async function createUpcomingEvent(totalSeats = 5): Promise<string> {
    const res = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        eventCode: `CAN-${Math.random().toString(36).slice(2, 8).toUpperCase()}`,
        name: 'Cancellable Concert',
        description: 'Event for cancellation tests',
        venue: 'Mumbai Arena',
        category: 'concert',
        startsAt: '2027-08-20T18:00:00.000Z',
        endsAt: '2027-08-20T22:00:00.000Z',
        ticketPrice: '1000.00',
        totalSeats,
        minSeatsPerBooking: 1
      });
    return res.body.data.id as string;
  }

  beforeEach(async () => {
    await resetDatabase();

    const adminHash = await hashPassword('AdminPassword123');
    await prisma.user.create({
      data: {
        name: 'Admin User',
        email: 'admin@example.com',
        passwordHash: adminHash,
        role: 'ADMIN'
      }
    });

    const adminLogin = await request(app).post('/api/auth/login').send({
      email: 'admin@example.com',
      password: 'AdminPassword123'
    });
    adminToken = adminLogin.body.data.accessToken as string;

    const u1 = await request(app).post('/api/auth/register').send({
      name: 'User One',
      email: 'user1@example.com',
      password: 'UserPassword123'
    });
    user1Token = u1.body.data.accessToken as string;
    user1Id = u1.body.data.user.id as string;

    const u2 = await request(app).post('/api/auth/register').send({
      name: 'User Two',
      email: 'user2@example.com',
      password: 'UserPassword123'
    });
    user2Token = u2.body.data.accessToken as string;
  });

  afterAll(async () => {
    await disconnectDatabase();
  });

  describe('GET /api/bookings/me', () => {
    it('returns only the authenticated user bookings with event details', async () => {
      const eventId = await createUpcomingEvent(10);

      await request(app)
        .post(`/api/events/${eventId}/book`)
        .set('Authorization', `Bearer ${user1Token}`)
        .send({ tickets: 2 });

      await request(app)
        .post(`/api/events/${eventId}/book`)
        .set('Authorization', `Bearer ${user2Token}`)
        .send({ tickets: 3 });

      const res = await request(app)
        .get('/api/bookings/me')
        .set('Authorization', `Bearer ${user1Token}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data).toHaveLength(1);
      expect(res.body.data[0].userId).toBe(user1Id);
      expect(res.body.data[0].ticketQuantity).toBe(2);
      expect(res.body.data[0].event).toMatchObject({
        id: eventId,
        name: 'Cancellable Concert'
      });
    });

    it('rejects unauthenticated requests with 401', async () => {
      const res = await request(app).get('/api/bookings/me');
      expect(res.status).toBe(401);
      expect(res.body.code).toBe('UNAUTHENTICATED');
    });
  });

  describe('POST /api/bookings/:id/cancel', () => {
    it('Scenario 3: user books 4 of 5 tickets and cancels, restoring inventory to 5', async () => {
      const eventId = await createUpcomingEvent(5);

      const bookRes = await request(app)
        .post(`/api/events/${eventId}/book`)
        .set('Authorization', `Bearer ${user1Token}`)
        .send({ tickets: 4 });
      const bookingId = bookRes.body.data.id as string;

      const afterBook = await prisma.event.findUnique({ where: { id: eventId } });
      expect(afterBook?.availableSeats).toBe(1);

      const cancelRes = await request(app)
        .post(`/api/bookings/${bookingId}/cancel`)
        .set('Authorization', `Bearer ${user1Token}`);

      expect(cancelRes.status).toBe(200);
      expect(cancelRes.body.success).toBe(true);
      expect(cancelRes.body.data.status).toBe('CANCELLED');

      const afterCancel = await prisma.event.findUnique({ where: { id: eventId } });
      expect(afterCancel?.availableSeats).toBe(5);
    });

    it('forbids another user and even ADMIN from cancelling someone else booking', async () => {
      const eventId = await createUpcomingEvent(5);
      const bookRes = await request(app)
        .post(`/api/events/${eventId}/book`)
        .set('Authorization', `Bearer ${user1Token}`)
        .send({ tickets: 2 });
      const bookingId = bookRes.body.data.id as string;

      const otherUserRes = await request(app)
        .post(`/api/bookings/${bookingId}/cancel`)
        .set('Authorization', `Bearer ${user2Token}`);
      expect(otherUserRes.status).toBe(403);
      expect(otherUserRes.body.code).toBe('FORBIDDEN');

      const adminRes = await request(app)
        .post(`/api/bookings/${bookingId}/cancel`)
        .set('Authorization', `Bearer ${adminToken}`);
      expect(adminRes.status).toBe(403);
      expect(adminRes.body.code).toBe('FORBIDDEN');
    });

    it('rejects cancelling an already cancelled booking with 409', async () => {
      const eventId = await createUpcomingEvent(5);
      const bookRes = await request(app)
        .post(`/api/events/${eventId}/book`)
        .set('Authorization', `Bearer ${user1Token}`)
        .send({ tickets: 2 });
      const bookingId = bookRes.body.data.id as string;

      await request(app)
        .post(`/api/bookings/${bookingId}/cancel`)
        .set('Authorization', `Bearer ${user1Token}`);

      const secondCancel = await request(app)
        .post(`/api/bookings/${bookingId}/cancel`)
        .set('Authorization', `Bearer ${user1Token}`);

      expect(secondCancel.status).toBe(409);
      expect(secondCancel.body.code).toBe('BOOKING_ALREADY_CANCELLED');

      const dbEvent = await prisma.event.findUnique({ where: { id: eventId } });
      expect(dbEvent?.availableSeats).toBe(5);
    });

    it('rejects cancelling a booking for a past event with 409', async () => {
      const pastEvent = await prisma.event.create({
        data: {
          eventCode: 'PAST-CAN-001',
          name: 'Past Event',
          description: 'Already started',
          venue: 'Old Venue',
          category: 'concert',
          startsAt: new Date('2020-01-01T18:00:00.000Z'),
          endsAt: new Date('2020-01-01T21:00:00.000Z'),
          ticketPrice: '500.00',
          totalSeats: 10,
          availableSeats: 8,
          status: 'ACTIVE'
        }
      });

      const booking = await prisma.booking.create({
        data: {
          bookingReference: 'BK-PAST-001',
          userId: user1Id,
          eventId: pastEvent.id,
          ticketQuantity: 2,
          unitPriceAtBooking: '500.00',
          totalPrice: '1000.00',
          status: 'CONFIRMED'
        }
      });

      const res = await request(app)
        .post(`/api/bookings/${booking.id}/cancel`)
        .set('Authorization', `Bearer ${user1Token}`);

      expect(res.status).toBe(409);
      expect(res.body.code).toBe('EVENT_ALREADY_STARTED');

      const dbEvent = await prisma.event.findUnique({ where: { id: pastEvent.id } });
      expect(dbEvent?.availableSeats).toBe(8);
    });

    it('returns 404 when booking does not exist', async () => {
      const res = await request(app)
        .post('/api/bookings/00000000-0000-0000-0000-000000000000/cancel')
        .set('Authorization', `Bearer ${user1Token}`);

      expect(res.status).toBe(404);
      expect(res.body.code).toBe('BOOKING_NOT_FOUND');
    });

    it('Scenario 4: concurrent cancellation requests restore inventory only once', async () => {
      const eventId = await createUpcomingEvent(5);
      const bookRes = await request(app)
        .post(`/api/events/${eventId}/book`)
        .set('Authorization', `Bearer ${user1Token}`)
        .send({ tickets: 3 });
      const bookingId = bookRes.body.data.id as string;

      const [res1, res2] = await Promise.all([
        request(app)
          .post(`/api/bookings/${bookingId}/cancel`)
          .set('Authorization', `Bearer ${user1Token}`),
        request(app)
          .post(`/api/bookings/${bookingId}/cancel`)
          .set('Authorization', `Bearer ${user1Token}`)
      ]);

      const statuses = [res1.status, res2.status].sort((a, b) => a - b);
      expect(statuses).toEqual([200, 409]);

      const dbEvent = await prisma.event.findUnique({ where: { id: eventId } });
      expect(dbEvent?.availableSeats).toBe(5);
    });

    it('rolls back booking status if inventory restoration fails inside transaction', async () => {
      const eventId = await createUpcomingEvent(5);
      const bookRes = await request(app)
        .post(`/api/events/${eventId}/book`)
        .set('Authorization', `Bearer ${user1Token}`)
        .send({ tickets: 2 });
      const bookingId = bookRes.body.data.id as string;

      const originalTransaction = prisma.$transaction.bind(prisma);
      const spy = vi.spyOn(prisma, '$transaction').mockImplementationOnce(async (fn: never) => {
        return originalTransaction(async (tx) => {
          const proxyTx = {
            ...tx,
            event: {
              ...tx.event,
              update: () => Promise.reject(new Error('Simulated inventory restore failure'))
            }
          };
          return (fn as (client: typeof proxyTx) => Promise<unknown>)(proxyTx);
        });
      });

      const res = await request(app)
        .post(`/api/bookings/${bookingId}/cancel`)
        .set('Authorization', `Bearer ${user1Token}`);

      spy.mockRestore();

      expect(res.status).toBe(500);
      const dbBooking = await prisma.booking.findUnique({ where: { id: bookingId } });
      expect(dbBooking?.status).toBe('CONFIRMED');

      const dbEvent = await prisma.event.findUnique({ where: { id: eventId } });
      expect(dbEvent?.availableSeats).toBe(3);
    });
  });
});
