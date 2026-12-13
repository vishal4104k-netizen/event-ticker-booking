import request from 'supertest';
import { beforeEach, afterAll, describe, it, expect } from 'vitest';
import { createApp } from '../../src/app';
import { prisma, disconnectDatabase } from '../../src/config/database';
import { resetDatabase } from '../helpers/testDb';
import { hashPassword } from '../../src/modules/auth/password';

describe('Booking Idempotency & Reliability (Integration)', () => {
  const app = createApp();
  let adminToken: string;
  let user1Token: string;
  let user2Token: string;

  async function createUpcomingEvent(totalSeats = 10): Promise<string> {
    const res = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        eventCode: `IDEM-${Math.random().toString(36).slice(2, 8).toUpperCase()}`,
        name: 'Idempotency Concert',
        description: 'Testing durable idempotency',
        venue: 'Delhi Arena',
        category: 'concert',
        startsAt: '2027-09-10T18:00:00.000Z',
        endsAt: '2027-09-10T22:00:00.000Z',
        ticketPrice: '1200.00',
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
        name: 'Admin',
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

  it('replays original booking when same Idempotency-Key and same payload are sent', async () => {
    const eventId = await createUpcomingEvent(10);
    const key = 'idem-key-001';

    const first = await request(app)
      .post(`/api/events/${eventId}/book`)
      .set('Authorization', `Bearer ${user1Token}`)
      .set('Idempotency-Key', key)
      .send({ tickets: 2 });

    expect(first.status).toBe(201);

    const second = await request(app)
      .post(`/api/events/${eventId}/book`)
      .set('Authorization', `Bearer ${user1Token}`)
      .set('Idempotency-Key', key)
      .send({ tickets: 2 });

    expect(second.status).toBe(201);
    expect(second.body.data.bookingReference).toBe(first.body.data.bookingReference);
    expect(second.body.data.id).toBe(first.body.data.id);

    const dbEvent = await prisma.event.findUnique({ where: { id: eventId } });
    expect(dbEvent?.availableSeats).toBe(8);

    const bookingCount = await prisma.booking.count({ where: { eventId } });
    expect(bookingCount).toBe(1);
  });

  it('returns 409 conflict when same Idempotency-Key is reused with different payload', async () => {
    const eventId = await createUpcomingEvent(10);
    const key = 'idem-key-conflict';

    const first = await request(app)
      .post(`/api/events/${eventId}/book`)
      .set('Authorization', `Bearer ${user1Token}`)
      .set('Idempotency-Key', key)
      .send({ tickets: 2 });
    expect(first.status).toBe(201);

    const conflict = await request(app)
      .post(`/api/events/${eventId}/book`)
      .set('Authorization', `Bearer ${user1Token}`)
      .set('Idempotency-Key', key)
      .send({ tickets: 3 });

    expect(conflict.status).toBe(409);
    expect(conflict.body.code).toBe('IDEMPOTENCY_KEY_CONFLICT');
  });

  it('scopes Idempotency-Key per user so different users do not collide', async () => {
    const eventId = await createUpcomingEvent(10);
    const sharedKey = 'client-key-shared';

    const res1 = await request(app)
      .post(`/api/events/${eventId}/book`)
      .set('Authorization', `Bearer ${user1Token}`)
      .set('Idempotency-Key', sharedKey)
      .send({ tickets: 2 });

    const res2 = await request(app)
      .post(`/api/events/${eventId}/book`)
      .set('Authorization', `Bearer ${user2Token}`)
      .set('Idempotency-Key', sharedKey)
      .send({ tickets: 2 });

    expect(res1.status).toBe(201);
    expect(res2.status).toBe(201);
    expect(res1.body.data.id).not.toBe(res2.body.data.id);

    const dbEvent = await prisma.event.findUnique({ where: { id: eventId } });
    expect(dbEvent?.availableSeats).toBe(6);
  });

  it('deduplicates concurrent requests with the same Idempotency-Key without creating duplicate bookings', async () => {
    const eventId = await createUpcomingEvent(10);
    const key = 'concurrent-idem-key';

    const responses = await Promise.all(
      Array.from({ length: 5 }, () =>
        request(app)
          .post(`/api/events/${eventId}/book`)
          .set('Authorization', `Bearer ${user1Token}`)
          .set('Idempotency-Key', key)
          .send({ tickets: 2 })
      )
    );

    for (const res of responses) {
      expect(res.status).toBe(201);
      expect(res.body.data.bookingReference).toBe(responses[0]?.body.data.bookingReference);
    }

    const dbEvent = await prisma.event.findUnique({ where: { id: eventId } });
    expect(dbEvent?.availableSeats).toBe(8);

    const bookingCount = await prisma.booking.count({ where: { eventId } });
    expect(bookingCount).toBe(1);
  });

  it('enforces rate limiting headers when rate limiting is enabled', async () => {
    const rateLimitedApp = createApp({ enableRateLimit: true });
    const res = await request(rateLimitedApp).get('/health');

    expect(res.status).toBe(200);
    expect(res.headers['ratelimit-limit']).toBeDefined();
  });
});
