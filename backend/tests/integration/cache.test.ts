import request from 'supertest';
import { beforeEach, afterAll, describe, it, expect, vi } from 'vitest';
import { createApp } from '../../src/app';
import { prisma, disconnectDatabase } from '../../src/config/database';
import { resetDatabase } from '../helpers/testDb';
import { hashPassword } from '../../src/modules/auth/password';
import { cacheService } from '../../src/shared/cache/cacheService';

describe('Redis Cache Integration & Fallback (Integration)', () => {
  const app = createApp();
  let adminToken: string;
  let userToken: string;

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
      name: 'User',
      email: 'user@example.com',
      password: 'UserPassword123'
    });
    userToken = u1.body.data.accessToken as string;
  });

  afterAll(async () => {
    await disconnectDatabase();
  });

  it('caches upcoming events and event details, and invalidates on inventory/booking/cancellation updates', async () => {
    const createRes = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        eventCode: 'CACHE-001',
        name: 'Cached Concert',
        description: 'Testing cache invalidation',
        venue: 'Pune Arena',
        category: 'concert',
        startsAt: '2027-10-10T18:00:00.000Z',
        endsAt: '2027-10-10T22:00:00.000Z',
        ticketPrice: '900.00',
        totalSeats: 10,
        minSeatsPerBooking: 1
      });
    const eventId = createRes.body.data.id as string;

    const getSpy = vi.spyOn(cacheService, 'getJson');
    const setSpy = vi.spyOn(cacheService, 'setJson');
    const invalidateSpy = vi.spyOn(cacheService, 'invalidateEventCaches');

    await request(app).get('/api/events');
    expect(getSpy).toHaveBeenCalledWith('events:upcoming');
    expect(setSpy).toHaveBeenCalledWith('events:upcoming', expect.any(Array), expect.any(Number));

    await request(app).get(`/api/events/${eventId}`);
    expect(getSpy).toHaveBeenCalledWith(`events:detail:${eventId}`);
    expect(setSpy).toHaveBeenCalledWith(
      `events:detail:${eventId}`,
      expect.objectContaining({ id: eventId }),
      expect.any(Number)
    );

    // Add seats invalidates cache
    await request(app)
      .post(`/api/events/${eventId}/add-seats`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ seats: 5 });
    expect(invalidateSpy).toHaveBeenCalledWith(eventId);

    // Booking invalidates cache
    const bookRes = await request(app)
      .post(`/api/events/${eventId}/book`)
      .set('Authorization', `Bearer ${userToken}`)
      .send({ tickets: 2 });
    expect(bookRes.status).toBe(201);
    expect(invalidateSpy).toHaveBeenCalledWith(eventId);

    // Cancellation invalidates cache
    const bookingId = bookRes.body.data.id as string;
    const cancelRes = await request(app)
      .post(`/api/bookings/${bookingId}/cancel`)
      .set('Authorization', `Bearer ${userToken}`);
    expect(cancelRes.status).toBe(200);
    expect(invalidateSpy).toHaveBeenCalledWith(eventId);

    getSpy.mockRestore();
    setSpy.mockRestore();
    invalidateSpy.mockRestore();
  });

  it('continues to serve events and book tickets safely even if cache operations fail', async () => {
    const createRes = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        eventCode: 'FALLBACK-001',
        name: 'Fallback Concert',
        description: 'Testing Redis failure resilience',
        venue: 'Jaipur Arena',
        category: 'concert',
        startsAt: '2027-11-10T18:00:00.000Z',
        endsAt: '2027-11-10T22:00:00.000Z',
        ticketPrice: '500.00',
        totalSeats: 2,
        minSeatsPerBooking: 1
      });
    const eventId = createRes.body.data.id as string;

    const getSpy = vi.spyOn(cacheService, 'getJson').mockResolvedValueOnce(null);
    const listRes = await request(app).get('/api/events');
    expect(listRes.status).toBe(200);
    expect(listRes.body.data).toHaveLength(1);
    getSpy.mockRestore();

    const bookRes = await request(app)
      .post(`/api/events/${eventId}/book`)
      .set('Authorization', `Bearer ${userToken}`)
      .send({ tickets: 2 });
    expect(bookRes.status).toBe(201);
  });

  it('reports database and redis status in /health', async () => {
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body.data.database).toBe('up');
    expect(['disabled', 'up', 'down']).toContain(res.body.data.redis);
  });
});
