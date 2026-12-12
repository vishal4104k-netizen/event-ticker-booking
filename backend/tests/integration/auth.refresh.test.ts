import express from 'express';
import request from 'supertest';
import { beforeEach, afterAll, describe, it, expect } from 'vitest';
import { createApp } from '../../src/app';
import { prisma, disconnectDatabase } from '../../src/config/database';
import { resetDatabase } from '../helpers/testDb';
import { authenticate } from '../../src/middleware/authenticate';
import { authorize } from '../../src/middleware/authorize';
import { errorHandler } from '../../src/middleware/errorHandler';
import { hashPassword } from '../../src/modules/auth/password';

describe('Refresh Token, Logout & SUPER_ADMIN Authorization (Integration)', () => {
  const app = createApp();

  beforeEach(async () => {
    await resetDatabase();
  });

  afterAll(async () => {
    await disconnectDatabase();
  });

  it('issues refreshToken on register and login, and rotates it on POST /api/auth/refresh', async () => {
    const reg = await request(app).post('/api/auth/register').send({
      name: 'Refresh User',
      email: 'refresh@example.com',
      password: 'StrongPassword123'
    });

    expect(reg.status).toBe(201);
    expect(reg.body.data.refreshToken).toEqual(expect.any(String));

    const firstRefreshToken = reg.body.data.refreshToken as string;

    const refreshRes = await request(app)
      .post('/api/auth/refresh')
      .send({ refreshToken: firstRefreshToken });

    expect(refreshRes.status).toBe(200);
    expect(refreshRes.body.data.accessToken).toEqual(expect.any(String));
    expect(refreshRes.body.data.refreshToken).toEqual(expect.any(String));
    expect(refreshRes.body.data.refreshToken).not.toBe(firstRefreshToken);

    // Reusing the rotated token must fail with 401
    const replayRes = await request(app)
      .post('/api/auth/refresh')
      .send({ refreshToken: firstRefreshToken });

    expect(replayRes.status).toBe(401);
    expect(replayRes.body.code).toBe('UNAUTHENTICATED');
  });

  it('revokes refreshToken on POST /api/auth/logout', async () => {
    const reg = await request(app).post('/api/auth/register').send({
      name: 'Logout User',
      email: 'logout@example.com',
      password: 'StrongPassword123'
    });
    const refreshToken = reg.body.data.refreshToken as string;

    const logoutRes = await request(app).post('/api/auth/logout').send({ refreshToken });
    expect(logoutRes.status).toBe(200);

    const refreshAfterLogout = await request(app)
      .post('/api/auth/refresh')
      .send({ refreshToken });

    expect(refreshAfterLogout.status).toBe(401);
    expect(refreshAfterLogout.body.code).toBe('UNAUTHENTICATED');
  });

  it('enforces SUPER_ADMIN authorization separately from ADMIN', async () => {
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
    const superLogin = await request(app).post('/api/auth/login').send({
      email: 'super@example.com',
      password: 'AdminPassword123'
    });

    const testApp = express();
    testApp.get('/super-only', authenticate, authorize('SUPER_ADMIN'), (_req, res) => {
      res.status(200).json({ success: true });
    });
    testApp.use(errorHandler);

    const adminAttempt = await request(testApp)
      .get('/super-only')
      .set('Authorization', `Bearer ${adminLogin.body.data.accessToken}`);
    expect(adminAttempt.status).toBe(403);

    const superAttempt = await request(testApp)
      .get('/super-only')
      .set('Authorization', `Bearer ${superLogin.body.data.accessToken}`);
    expect(superAttempt.status).toBe(200);
  });
});
