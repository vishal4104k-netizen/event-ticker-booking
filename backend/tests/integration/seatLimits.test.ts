import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app';
import { disconnectDatabase, prisma } from '../../src/config/database';
import { hashPassword } from '../../src/modules/auth/password';
import { resetDatabase } from '../helpers/testDb';

describe('Per-Event Seat Purchase Limits (Integration)', () => {
  const app = createApp();
  let adminToken: string;
  let user1Token: string;
  let user2Token: string;

  async function createEvent(overrides: Record<string, unknown> = {}) {
    const res = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        eventCode: `LIM-${Math.random().toString(36).slice(2, 8).toUpperCase()}`,
        name: 'Limited Seat Concert',
        description: 'Testing min and max seat limits',
        venue: 'Bengaluru Arena',
        category: 'concert',
        startsAt: '2027-10-20T18:00:00.000Z',
        endsAt: '2027-10-20T22:00:00.000Z',
        ticketPrice: '500.00',
        totalSeats: 30,
        ...overrides
      });
    return res;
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

  it('defaults event limits to min 6 seats per purchase and max 10 seats per user, and enforces them on quick booking', async () => {
    const eventRes = await createEvent();
    expect(eventRes.status).toBe(201);
    expect(eventRes.body.data.minSeatsPerBooking).toBe(6);
    expect(eventRes.body.data.maxSeatsPerUser).toBe(10);
    const eventId = eventRes.body.data.id as string;

    // Fewer than 6 seats -> 400 MIN_SEATS_NOT_MET
    const belowMin = await request(app)
      .post(`/api/events/${eventId}/book`)
      .set('Authorization', `Bearer ${user1Token}`)
      .send({ tickets: 5 });
    expect(belowMin.status).toBe(400);
    expect(belowMin.body.code).toBe('MIN_SEATS_NOT_MET');

    // 6 seats -> 201
    const firstBooking = await request(app)
      .post(`/api/events/${eventId}/book`)
      .set('Authorization', `Bearer ${user1Token}`)
      .send({ tickets: 6 });
    expect(firstBooking.status).toBe(201);
    expect(firstBooking.body.data.ticketQuantity).toBe(6);

    // Another 6 seats by same user -> 6 + 6 = 12 > 10 -> 409 MAX_SEATS_PER_USER_EXCEEDED
    const exceedMax = await request(app)
      .post(`/api/events/${eventId}/book`)
      .set('Authorization', `Bearer ${user1Token}`)
      .send({ tickets: 6 });
    expect(exceedMax.status).toBe(409);
    expect(exceedMax.body.code).toBe('MAX_SEATS_PER_USER_EXCEEDED');

    // Different user can still book 6 seats
    const secondUserBooking = await request(app)
      .post(`/api/events/${eventId}/book`)
      .set('Authorization', `Bearer ${user2Token}`)
      .send({ tickets: 6 });
    expect(secondUserBooking.status).toBe(201);

    // Cancelling first booking frees up user1's quota
    const bookingId = firstBooking.body.data.id as string;
    const cancelRes = await request(app)
      .post(`/api/bookings/${bookingId}/cancel`)
      .set('Authorization', `Bearer ${user1Token}`);
    expect(cancelRes.status).toBe(200);

    const rebook = await request(app)
      .post(`/api/events/${eventId}/book`)
      .set('Authorization', `Bearer ${user1Token}`)
      .send({ tickets: 6 });
    expect(rebook.status).toBe(201);
  });

  it('allows ADMIN to update minSeatsPerBooking and maxSeatsPerUser and enforces them on seat holds', async () => {
    const eventRes = await createEvent({ minSeatsPerBooking: 6, maxSeatsPerUser: 8 });
    expect(eventRes.status).toBe(201);
    const eventId = eventRes.body.data.id as string;

    const seatsRes = await request(app).get(`/api/events/${eventId}/seats`);
    const seatIds = (seatsRes.body.data as Array<{ id: string }>).map((s) => s.id);

    // Holding 3 seats fails when minSeatsPerBooking is 6
    const holdTooFew = await request(app)
      .post('/api/bookings/hold')
      .set('Authorization', `Bearer ${user1Token}`)
      .send({ eventId, seatIds: seatIds.slice(0, 3) });
    expect(holdTooFew.status).toBe(400);
    expect(holdTooFew.body.code).toBe('MIN_SEATS_NOT_MET');

    // Holding 9 seats fails when maxSeatsPerUser is 8
    const holdTooMany = await request(app)
      .post('/api/bookings/hold')
      .set('Authorization', `Bearer ${user1Token}`)
      .send({ eventId, seatIds: seatIds.slice(0, 9) });
    expect(holdTooMany.status).toBe(409);
    expect(holdTooMany.body.code).toBe('MAX_SEATS_PER_USER_EXCEEDED');

    // Admin updates limits to min=2, max=12
    const updateRes = await request(app)
      .put(`/api/events/${eventId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ minSeatsPerBooking: 2, maxSeatsPerUser: 12 });
    expect(updateRes.status).toBe(200);
    expect(updateRes.body.data.minSeatsPerBooking).toBe(2);
    expect(updateRes.body.data.maxSeatsPerUser).toBe(12);

    // Now holding 3 seats succeeds
    const holdOk = await request(app)
      .post('/api/bookings/hold')
      .set('Authorization', `Bearer ${user1Token}`)
      .send({ eventId, seatIds: seatIds.slice(0, 3) });
    expect(holdOk.status).toBe(201);

    // Holding 10 more seats -> 3 + 10 = 13 > 12 -> 409 MAX_SEATS_PER_USER_EXCEEDED
    const holdExceed = await request(app)
      .post('/api/bookings/hold')
      .set('Authorization', `Bearer ${user1Token}`)
      .send({ eventId, seatIds: seatIds.slice(3, 13) });
    expect(holdExceed.status).toBe(409);
    expect(holdExceed.body.code).toBe('MAX_SEATS_PER_USER_EXCEEDED');
  });
});
