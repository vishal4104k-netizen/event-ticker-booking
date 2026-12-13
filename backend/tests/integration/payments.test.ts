import crypto from 'crypto';
import request from 'supertest';
import { beforeEach, afterAll, describe, it, expect } from 'vitest';
import { createApp } from '../../src/app';
import { prisma, disconnectDatabase } from '../../src/config/database';
import { env } from '../../src/config/environment';
import { resetDatabase } from '../helpers/testDb';
import { hashPassword } from '../../src/modules/auth/password';

function signPayment(orderId: string, paymentId: string): string {
  return crypto
    .createHmac('sha256', env.RAZORPAY_KEY_SECRET)
    .update(`${orderId}|${paymentId}`)
    .digest('hex');
}

describe('Payments, Verification, Tickets & Seat Confirmation (Integration)', () => {
  const app = createApp();
  let adminToken: string;
  let user1Token: string;
  let user2Token: string;
  let eventId: string;
  let seatIds: string[];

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

    const ev = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        eventCode: 'PAY-EVT-001',
        name: 'Symphony Live',
        description: 'Live concert',
        venue: 'Delhi Stadium',
        category: 'concert',
        startsAt: '2027-12-10T18:00:00.000Z',
        endsAt: '2027-12-10T22:00:00.000Z',
        ticketPrice: '1000.00',
        totalSeats: 10,
        minSeatsPerBooking: 1
      });
    eventId = ev.body.data.id as string;

    const seatsRes = await request(app).get(`/api/events/${eventId}/seats`);
    seatIds = [seatsRes.body.data[0].id as string, seatsRes.body.data[1].id as string];
  });

  afterAll(async () => {
    await disconnectDatabase();
  });

  it('creates order, verifies signature, confirms booking, books seats, and generates QR tickets', async () => {
    const holdRes = await request(app)
      .post('/api/bookings/hold')
      .set('Authorization', `Bearer ${user1Token}`)
      .send({ eventId, seatIds });
    const bookingId = holdRes.body.data.booking.id as string;

    const orderRes = await request(app)
      .post('/api/payments/create-order')
      .set('Authorization', `Bearer ${user1Token}`)
      .send({ bookingId });

    expect(orderRes.status).toBe(201);
    expect(orderRes.body.data.orderId).toMatch(/^order_/);
    const orderId = orderRes.body.data.orderId as string;
    const paymentId = 'pay_test_001';
    const signature = signPayment(orderId, paymentId);

    const verifyRes = await request(app)
      .post('/api/payments/verify')
      .set('Authorization', `Bearer ${user1Token}`)
      .send({ bookingId, orderId, paymentId, signature });

    expect(verifyRes.status).toBe(200);
    expect(verifyRes.body.data.booking.status).toBe('CONFIRMED');
    expect(verifyRes.body.data.payment.status).toBe('SUCCESS');
    expect(verifyRes.body.data.tickets).toHaveLength(2);
    expect(verifyRes.body.data.tickets[0].ticketCode).toMatch(/^TKT-/);
    expect(verifyRes.body.data.tickets[0].qrPayload).toBeDefined();

    // Idempotent duplicate verification returns same result without duplicating tickets
    const dupVerify = await request(app)
      .post('/api/payments/verify')
      .set('Authorization', `Bearer ${user1Token}`)
      .send({ bookingId, orderId, paymentId, signature });

    expect(dupVerify.status).toBe(200);
    expect(dupVerify.body.data.tickets).toHaveLength(2);

    const dbEvent = await prisma.event.findUnique({ where: { id: eventId } });
    expect(dbEvent?.availableSeats).toBe(8);

    const dbSeats = await prisma.seat.findMany({ where: { id: { in: seatIds } } });
    expect(dbSeats.every((s) => s.status === 'BOOKED')).toBe(true);

    // Booking details & tickets endpoints
    const detailRes = await request(app)
      .get(`/api/bookings/${bookingId}`)
      .set('Authorization', `Bearer ${user1Token}`);
    expect(detailRes.status).toBe(200);
    expect(detailRes.body.data.tickets).toHaveLength(2);

    const otherUserDetail = await request(app)
      .get(`/api/bookings/${bookingId}`)
      .set('Authorization', `Bearer ${user2Token}`);
    expect(otherUserDetail.status).toBe(403);

    // Cancelling confirmed seat-based booking releases BOOKED seats back to AVAILABLE
    const cancelRes = await request(app)
      .post(`/api/bookings/${bookingId}/cancel`)
      .set('Authorization', `Bearer ${user1Token}`);
    expect(cancelRes.status).toBe(200);

    const seatsAfterCancel = await prisma.seat.findMany({ where: { id: { in: seatIds } } });
    expect(seatsAfterCancel.every((s) => s.status === 'AVAILABLE')).toBe(true);
  });

  it('rejects invalid payment signature and releases held seats', async () => {
    const holdRes = await request(app)
      .post('/api/bookings/hold')
      .set('Authorization', `Bearer ${user1Token}`)
      .send({ eventId, seatIds });
    const bookingId = holdRes.body.data.booking.id as string;

    const orderRes = await request(app)
      .post('/api/payments/create-order')
      .set('Authorization', `Bearer ${user1Token}`)
      .send({ bookingId });
    const orderId = orderRes.body.data.orderId as string;

    const verifyRes = await request(app)
      .post('/api/payments/verify')
      .set('Authorization', `Bearer ${user1Token}`)
      .send({
        bookingId,
        orderId,
        paymentId: 'pay_bad_sig',
        signature: 'invalid-signature-hex'
      });

    expect(verifyRes.status).toBe(400);
    expect(verifyRes.body.code).toBe('PAYMENT_SIGNATURE_INVALID');

    const dbSeats = await prisma.seat.findMany({ where: { id: { in: seatIds } } });
    expect(dbSeats.every((s) => s.status === 'AVAILABLE')).toBe(true);

    const dbBooking = await prisma.booking.findUnique({ where: { id: bookingId } });
    expect(dbBooking?.status).toBe('PAYMENT_FAILED');
  });

  it('marks payment REFUNDED and rejects confirmation if seat hold expired before verify', async () => {
    const holdRes = await request(app)
      .post('/api/bookings/hold')
      .set('Authorization', `Bearer ${user1Token}`)
      .send({ eventId, seatIds });
    const bookingId = holdRes.body.data.booking.id as string;

    const orderRes = await request(app)
      .post('/api/payments/create-order')
      .set('Authorization', `Bearer ${user1Token}`)
      .send({ bookingId });
    const orderId = orderRes.body.data.orderId as string;

    // Expire hold
    await prisma.seat.updateMany({
      where: { bookingId },
      data: { holdExpiresAt: new Date(Date.now() - 5000) }
    });

    const paymentId = 'pay_late_001';
    const verifyRes = await request(app)
      .post('/api/payments/verify')
      .set('Authorization', `Bearer ${user1Token}`)
      .send({
        bookingId,
        orderId,
        paymentId,
        signature: signPayment(orderId, paymentId)
      });

    expect(verifyRes.status).toBe(409);
    expect(verifyRes.body.code).toBe('HOLD_EXPIRED_REFUNDED');

    const payment = await prisma.payment.findUnique({ where: { providerOrderId: orderId } });
    expect(payment?.status).toBe('REFUNDED');
  });
});
