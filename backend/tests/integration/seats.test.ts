import request from 'supertest';
import { beforeEach, afterAll, describe, it, expect } from 'vitest';
import { createApp } from '../../src/app';
import { prisma, disconnectDatabase } from '../../src/config/database';
import { resetDatabase } from '../helpers/testDb';
import { hashPassword } from '../../src/modules/auth/password';
import { releaseExpiredSeatHolds } from '../../src/modules/seats/seats.service';

describe('Seat Layout, 5-Minute Holds & Concurrency (Integration)', () => {
  const app = createApp();
  let adminToken: string;
  let user1Token: string;
  let user1Id: string;
  let user2Token: string;
  let eventId: string;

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
    user1Id = u1.body.data.user.id as string;

    const u2 = await request(app).post('/api/auth/register').send({
      name: 'User Two',
      email: 'user2@example.com',
      password: 'UserPassword123'
    });
    user2Token = u2.body.data.accessToken as string;

    const ev = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        eventCode: 'SEAT-EVT-001',
        name: 'Arena Rock Show',
        description: 'Live arena concert with categorized seating',
        venue: 'Mumbai Stadium',
        category: 'concert',
        startsAt: '2027-11-20T18:00:00.000Z',
        endsAt: '2027-11-20T22:00:00.000Z',
        ticketPrice: '1000.00',
        totalSeats: 20,
        minSeatsPerBooking: 1
      });
    eventId = ev.body.data.id as string;
  });

  afterAll(async () => {
    await disconnectDatabase();
  });

  it('auto-generates categorized seat layout on GET /api/events/:id/seats', async () => {
    const res = await request(app).get(`/api/events/${eventId}/seats`);

    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(20);
    expect(res.body.data[0]).toMatchObject({
      eventId,
      status: 'AVAILABLE'
    });
    const categories = new Set(res.body.data.map((s: { category: string }) => s.category));
    expect(categories.has('VIP')).toBe(true);
    expect(categories.has('STANDARD')).toBe(true);
  });

  it('allows ADMIN to configure custom seat layout and forbids regular USER', async () => {
    const userRes = await request(app)
      .post(`/api/events/${eventId}/seats/configure`)
      .set('Authorization', `Bearer ${user1Token}`)
      .send({
        rows: [{ rowLabel: 'A', count: 5, category: 'VIP', price: '2500.00' }]
      });
    expect(userRes.status).toBe(403);

    const adminRes = await request(app)
      .post(`/api/events/${eventId}/seats/configure`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        rows: [
          { rowLabel: 'A', count: 4, category: 'VIP', price: '2500.00' },
          { rowLabel: 'B', count: 6, category: 'STANDARD', price: '1000.00' }
        ]
      });

    expect(adminRes.status).toBe(200);
    expect(adminRes.body.data).toHaveLength(10);
  });

  it('holds selected seats for 5 minutes and prevents partial/other-user holds', async () => {
    const seatsRes = await request(app).get(`/api/events/${eventId}/seats`);
    const seat1 = seatsRes.body.data[0].id as string;
    const seat2 = seatsRes.body.data[1].id as string;
    const seat3 = seatsRes.body.data[2].id as string;

    const holdRes = await request(app)
      .post('/api/bookings/hold')
      .set('Authorization', `Bearer ${user1Token}`)
      .send({ eventId, seatIds: [seat1, seat2] });

    expect(holdRes.status).toBe(201);
    expect(holdRes.body.data.booking.status).toBe('PENDING');
    expect(holdRes.body.data.booking.userId).toBe(user1Id);
    expect(holdRes.body.data.seats).toHaveLength(2);
    expect(new Date(holdRes.body.data.holdExpiresAt).getTime()).toBeGreaterThan(
      Date.now() + 240_000
    );

    // User 2 tries to hold seat2 + seat3 -> must fail AND seat3 must remain AVAILABLE (atomic rollback)
    const conflictRes = await request(app)
      .post('/api/bookings/hold')
      .set('Authorization', `Bearer ${user2Token}`)
      .send({ eventId, seatIds: [seat2, seat3] });

    expect(conflictRes.status).toBe(409);
    expect(conflictRes.body.code).toBe('SEAT_NOT_AVAILABLE');

    const dbSeat3 = await prisma.seat.findUnique({ where: { id: seat3 } });
    expect(dbSeat3?.status).toBe('AVAILABLE');
  });

  it('Concurrency: 5 simultaneous users attempt to hold the same seat -> only 1 succeeds', async () => {
    const seatsRes = await request(app).get(`/api/events/${eventId}/seats`);
    const targetSeatId = seatsRes.body.data[0].id as string;

    const tokens: string[] = [];
    for (let i = 0; i < 5; i++) {
      const reg = await request(app)
        .post('/api/auth/register')
        .send({
          name: `Racer ${i}`,
          email: `racer${i}@example.com`,
          password: 'UserPassword123'
        });
      tokens.push(reg.body.data.accessToken as string);
    }

    const responses = await Promise.all(
      tokens.map((token) =>
        request(app)
          .post('/api/bookings/hold')
          .set('Authorization', `Bearer ${token}`)
          .send({ eventId, seatIds: [targetSeatId] })
      )
    );

    expect(responses.filter((r) => r.status === 201)).toHaveLength(1);
    expect(responses.filter((r) => r.status === 409)).toHaveLength(4);
  });

  it('allows holding user to release seats and forbids another user from releasing them', async () => {
    const seatsRes = await request(app).get(`/api/events/${eventId}/seats`);
    const seat1 = seatsRes.body.data[0].id as string;

    const holdRes = await request(app)
      .post('/api/bookings/hold')
      .set('Authorization', `Bearer ${user1Token}`)
      .send({ eventId, seatIds: [seat1] });

    const bookingId = holdRes.body.data.booking.id as string;

    const otherRelease = await request(app)
      .post('/api/bookings/release')
      .set('Authorization', `Bearer ${user2Token}`)
      .send({ bookingId });
    expect(otherRelease.status).toBe(403);

    const ownerRelease = await request(app)
      .post('/api/bookings/release')
      .set('Authorization', `Bearer ${user1Token}`)
      .send({ bookingId });
    expect(ownerRelease.status).toBe(200);

    const dbSeat = await prisma.seat.findUnique({ where: { id: seat1 } });
    expect(dbSeat?.status).toBe('AVAILABLE');
    expect(dbSeat?.heldBy).toBeNull();

    const dbBooking = await prisma.booking.findUnique({ where: { id: bookingId } });
    expect(dbBooking?.status).toBe('CANCELLED');
  });

  it('releases expired seat holds automatically and marks pending bookings EXPIRED', async () => {
    const seatsRes = await request(app).get(`/api/events/${eventId}/seats`);
    const seat1 = seatsRes.body.data[0].id as string;

    const holdRes = await request(app)
      .post('/api/bookings/hold')
      .set('Authorization', `Bearer ${user1Token}`)
      .send({ eventId, seatIds: [seat1] });
    const bookingId = holdRes.body.data.booking.id as string;

    // Backdate holdExpiresAt to simulate expiration
    await prisma.seat.update({
      where: { id: seat1 },
      data: { holdExpiresAt: new Date(Date.now() - 10_000) }
    });

    const releasedCount = await releaseExpiredSeatHolds();
    expect(releasedCount).toBe(1);

    const dbSeat = await prisma.seat.findUnique({ where: { id: seat1 } });
    expect(dbSeat?.status).toBe('AVAILABLE');

    const dbBooking = await prisma.booking.findUnique({ where: { id: bookingId } });
    expect(dbBooking?.status).toBe('EXPIRED');
  });
});
