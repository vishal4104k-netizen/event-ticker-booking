import request from 'supertest';
import { beforeEach, afterAll, describe, it, expect } from 'vitest';
import { createApp } from '../../src/app';
import { prisma, disconnectDatabase } from '../../src/config/database';
import { resetDatabase } from '../helpers/testDb';
import { hashPassword } from '../../src/modules/auth/password';

describe('Admin & Super Admin Management APIs (Integration)', () => {
  const app = createApp();
  let adminToken: string;
  let superAdminToken: string;
  let userToken: string;
  let regularUserId: string;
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
    await prisma.user.create({
      data: {
        name: 'Super Admin',
        email: 'super@example.com',
        passwordHash: adminHash,
        role: 'SUPER_ADMIN'
      }
    });

    const adminLogin = await request(app).post('/api/auth/login').send({
      email: 'admin@example.com',
      password: 'AdminPassword123'
    });
    adminToken = adminLogin.body.data.accessToken as string;

    const superLogin = await request(app).post('/api/auth/login').send({
      email: 'super@example.com',
      password: 'AdminPassword123'
    });
    superAdminToken = superLogin.body.data.accessToken as string;

    const u1 = await request(app).post('/api/auth/register').send({
      name: 'Customer One',
      email: 'customer@example.com',
      password: 'UserPassword123'
    });
    userToken = u1.body.data.accessToken as string;
    regularUserId = u1.body.data.user.id as string;

    const ev = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        eventCode: 'ADM-EVT-001',
        name: 'Admin Report Concert',
        description: 'Testing admin reports',
        venue: 'Delhi Arena',
        category: 'concert',
        startsAt: '2027-12-15T18:00:00.000Z',
        endsAt: '2027-12-15T22:00:00.000Z',
        ticketPrice: '1000.00',
        totalSeats: 20,
        minSeatsPerBooking: 1
      });
    eventId = ev.body.data.id as string;

    await request(app)
      .post(`/api/events/${eventId}/book`)
      .set('Authorization', `Bearer ${userToken}`)
      .send({ tickets: 3 });
  });

  afterAll(async () => {
    await disconnectDatabase();
  });

  it('returns dashboard summary and revenue reports for ADMIN and forbids USER', async () => {
    const userRes = await request(app)
      .get('/api/admin/dashboard')
      .set('Authorization', `Bearer ${userToken}`);
    expect(userRes.status).toBe(403);

    const dashRes = await request(app)
      .get('/api/admin/dashboard')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(dashRes.status).toBe(200);
    expect(dashRes.body.data).toMatchObject({
      totalEvents: 1,
      confirmedBookings: 1,
      totalRevenue: '3000.00'
    });

    const reportRes = await request(app)
      .get('/api/admin/reports')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(reportRes.status).toBe(200);
    expect(reportRes.body.data).toHaveLength(1);
    expect(reportRes.body.data[0]).toMatchObject({
      eventId,
      revenue: '3000.00',
      bookedSeats: 3
    });
  });

  it('lists and filters all bookings for ADMIN', async () => {
    const res = await request(app)
      .get('/api/admin/bookings')
      .set('Authorization', `Bearer ${adminToken}`)
      .query({ eventId });

    expect(res.status).toBe(200);
    expect(res.body.data.items).toHaveLength(1);
    expect(res.body.data.items[0].user.email).toBe('customer@example.com');
  });

  it('allows SUPER_ADMIN to promote user to ADMIN and view audit logs, while regular ADMIN is forbidden', async () => {
    const adminPromote = await request(app)
      .patch(`/api/admin/users/${regularUserId}/role`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ role: 'ADMIN' });
    expect(adminPromote.status).toBe(403);

    const superPromote = await request(app)
      .patch(`/api/admin/users/${regularUserId}/role`)
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({ role: 'ADMIN' });
    expect(superPromote.status).toBe(200);
    expect(superPromote.body.data.role).toBe('ADMIN');

    const logsRes = await request(app)
      .get('/api/admin/audit-logs')
      .set('Authorization', `Bearer ${superAdminToken}`);
    expect(logsRes.status).toBe(200);
    expect(logsRes.body.data.length).toBeGreaterThanOrEqual(1);
    expect(logsRes.body.data[0].action).toBe('USER_ROLE_UPDATED');
  });
});
