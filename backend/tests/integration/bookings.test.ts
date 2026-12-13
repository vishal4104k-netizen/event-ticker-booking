import request from 'supertest';
import { beforeEach, afterAll, describe, it, expect, vi } from 'vitest';
import { createApp } from '../../src/app';
import { prisma, disconnectDatabase } from '../../src/config/database';
import { resetDatabase } from '../helpers/testDb';
import { hashPassword } from '../../src/modules/auth/password';

describe('Booking API & Concurrency (Integration)', () => {
  const app = createApp();
  let adminToken: string;
  let userToken: string;
  let secondUserToken: string;

  async function createUpcomingEvent(overrides: Record<string, unknown> = {}): Promise<string> {
    const res = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        eventCode: `EVT-${Math.random().toString(36).slice(2, 8).toUpperCase()}`,
        name: 'Booking Test Concert',
        description: 'Live concert',
        venue: 'Ahmedabad Arena',
        category: 'concert',
        startsAt: '2027-07-15T18:00:00.000Z',
        endsAt: '2027-07-15T22:00:00.000Z',
        ticketPrice: '19.99',
        totalSeats: 10,
        minSeatsPerBooking: 1,
        ...overrides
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
    userToken = u1.body.data.accessToken as string;

    const u2 = await request(app).post('/api/auth/register').send({
      name: 'User Two',
      email: 'user2@example.com',
      password: 'UserPassword123'
    });
    secondUserToken = u2.body.data.accessToken as string;
  });

  afterAll(async () => {
    await disconnectDatabase();
  });

  it('books tickets successfully, preserves unit price, calculates total, and reduces inventory', async () => {
    const eventId = await createUpcomingEvent({ totalSeats: 10, ticketPrice: '19.99' });

    const res = await request(app)
      .post(`/api/events/${eventId}/book`)
      .set('Authorization', `Bearer ${userToken}`)
      .send({ tickets: 3 });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data).toMatchObject({
      eventId,
      ticketQuantity: 3,
      unitPriceAtBooking: '19.99',
      totalPrice: '59.97',
      status: 'CONFIRMED'
    });
    expect(res.body.data.bookingReference).toMatch(/^BK-/);

    const dbEvent = await prisma.event.findUnique({ where: { id: eventId } });
    expect(dbEvent?.availableSeats).toBe(7);

    const dbBookings = await prisma.booking.findMany({ where: { eventId } });
    expect(dbBookings).toHaveLength(1);
    expect(dbBookings[0]?.totalPrice.toFixed(2)).toBe('59.97');
  });

  it('rejects zero, negative, and decimal ticket quantities with 400', async () => {
    const eventId = await createUpcomingEvent();

    for (const tickets of [0, -1, 2.5]) {
      const res = await request(app)
        .post(`/api/events/${eventId}/book`)
        .set('Authorization', `Bearer ${userToken}`)
        .send({ tickets });

      expect(res.status).toBe(400);
      expect(res.body.code).toBe('VALIDATION_ERROR');
    }
  });

  it('rejects unauthenticated booking requests with 401', async () => {
    const eventId = await createUpcomingEvent();
    const res = await request(app).post(`/api/events/${eventId}/book`).send({ tickets: 1 });

    expect(res.status).toBe(401);
    expect(res.body.code).toBe('UNAUTHENTICATED');
  });

  it('returns 404 when event does not exist', async () => {
    const res = await request(app)
      .post('/api/events/00000000-0000-0000-0000-000000000000/book')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ tickets: 1 });

    expect(res.status).toBe(404);
    expect(res.body.code).toBe('EVENT_NOT_FOUND');
  });

  it('rejects booking when requested quantity exceeds available inventory with 409', async () => {
    const eventId = await createUpcomingEvent({ totalSeats: 2 });

    const res = await request(app)
      .post(`/api/events/${eventId}/book`)
      .set('Authorization', `Bearer ${userToken}`)
      .send({ tickets: 3 });

    expect(res.status).toBe(409);
    expect(res.body.code).toBe('INSUFFICIENT_INVENTORY');

    const dbEvent = await prisma.event.findUnique({ where: { id: eventId } });
    expect(dbEvent?.availableSeats).toBe(2);
  });

  it('rejects booking for past events with 409', async () => {
    const pastEvent = await prisma.event.create({
      data: {
        eventCode: 'PAST-BOOK-001',
        name: 'Past Event',
        description: 'Already started',
        venue: 'Old Arena',
        category: 'concert',
        startsAt: new Date('2020-01-01T18:00:00.000Z'),
        endsAt: new Date('2020-01-01T21:00:00.000Z'),
        ticketPrice: '500.00',
        totalSeats: 50,
        availableSeats: 50,
        status: 'ACTIVE'
      }
    });

    const res = await request(app)
      .post(`/api/events/${pastEvent.id}/book`)
      .set('Authorization', `Bearer ${userToken}`)
      .send({ tickets: 1 });

    expect(res.status).toBe(409);
    expect(res.body.code).toBe('PAST_EVENT_BOOKING_NOT_ALLOWED');
  });

  it('Concurrency Scenario 1: two simultaneous users compete for the last ticket', async () => {
    const eventId = await createUpcomingEvent({ totalSeats: 1 });

    const [res1, res2] = await Promise.all([
      request(app)
        .post(`/api/events/${eventId}/book`)
        .set('Authorization', `Bearer ${userToken}`)
        .send({ tickets: 1 }),
      request(app)
        .post(`/api/events/${eventId}/book`)
        .set('Authorization', `Bearer ${secondUserToken}`)
        .send({ tickets: 1 })
    ]);

    const statuses = [res1.status, res2.status].sort((a, b) => a - b);
    expect(statuses).toEqual([201, 409]);

    const dbEvent = await prisma.event.findUnique({ where: { id: eventId } });
    expect(dbEvent?.availableSeats).toBe(0);

    const confirmedCount = await prisma.booking.count({
      where: { eventId, status: 'CONFIRMED' }
    });
    expect(confirmedCount).toBe(1);
  });

  it('Concurrency Scenario 2: 10 simultaneous users request 2 tickets when 10 seats are available', async () => {
    const eventId = await createUpcomingEvent({ totalSeats: 10 });

    const tokens: string[] = [];
    for (let i = 0; i < 10; i++) {
      const reg = await request(app)
        .post('/api/auth/register')
        .send({
          name: `Concurrent User ${i}`,
          email: `concurrent${i}@example.com`,
          password: 'UserPassword123'
        });
      tokens.push(reg.body.data.accessToken as string);
    }

    const responses = await Promise.all(
      tokens.map((token) =>
        request(app)
          .post(`/api/events/${eventId}/book`)
          .set('Authorization', `Bearer ${token}`)
          .send({ tickets: 2 })
      )
    );

    const created = responses.filter((r) => r.status === 201);
    const conflicts = responses.filter((r) => r.status === 409);

    expect(created).toHaveLength(5);
    expect(conflicts).toHaveLength(5);

    const dbEvent = await prisma.event.findUnique({ where: { id: eventId } });
    expect(dbEvent?.availableSeats).toBe(0);

    const confirmedCount = await prisma.booking.count({
      where: { eventId, status: 'CONFIRMED' }
    });
    expect(confirmedCount).toBe(5);
  });

  it('rolls back inventory decrement if booking insert fails inside transaction', async () => {
    const eventId = await createUpcomingEvent({ totalSeats: 5 });

    const originalTransaction = prisma.$transaction.bind(prisma);
    const spy = vi.spyOn(prisma, '$transaction').mockImplementationOnce(async (fn: never) => {
      return originalTransaction(async (tx) => {
        const proxyTx = {
          ...tx,
          booking: {
            ...tx.booking,
            create: () => Promise.reject(new Error('Simulated DB failure'))
          }
        };
        return (fn as (client: typeof proxyTx) => Promise<unknown>)(proxyTx);
      });
    });

    const res = await request(app)
      .post(`/api/events/${eventId}/book`)
      .set('Authorization', `Bearer ${userToken}`)
      .send({ tickets: 2 });

    spy.mockRestore();

    expect(res.status).toBe(500);
    const dbEvent = await prisma.event.findUnique({ where: { id: eventId } });
    expect(dbEvent?.availableSeats).toBe(5);
  });
});
