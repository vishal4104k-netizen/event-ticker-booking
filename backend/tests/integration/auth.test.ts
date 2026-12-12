import express from 'express';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { beforeEach, afterAll, describe, it, expect } from 'vitest';
import { createApp } from '../../src/app';
import { prisma, disconnectDatabase } from '../../src/config/database';
import { env } from '../../src/config/environment';
import { resetDatabase } from '../helpers/testDb';
import { authenticate } from '../../src/middleware/authenticate';
import { authorize } from '../../src/middleware/authorize';
import { errorHandler } from '../../src/middleware/errorHandler';
import { hashPassword } from '../../src/modules/auth/password';

describe('Authentication & Authorization API (Integration)', () => {
  const app = createApp();

  beforeEach(async () => {
    await resetDatabase();
  });

  afterAll(async () => {
    await disconnectDatabase();
  });

  describe('POST /api/auth/register', () => {
    it('registers a new user and returns 201 with user and accessToken', async () => {
      const res = await request(app).post('/api/auth/register').send({
        name: 'Vishal',
        email: 'user@example.com',
        password: 'StrongPassword123'
      });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data.user).toMatchObject({
        name: 'Vishal',
        email: 'user@example.com',
        role: 'USER'
      });
      expect(res.body.data.user.id).toBeDefined();
      expect(res.body.data.user.passwordHash).toBeUndefined();
      expect(res.body.data.accessToken).toEqual(expect.any(String));

      const dbUser = await prisma.user.findUnique({ where: { email: 'user@example.com' } });
      expect(dbUser).not.toBeNull();
      expect(dbUser?.passwordHash).not.toBe('StrongPassword123');
    });

    it('ignores client-supplied role and always assigns USER', async () => {
      const res = await request(app).post('/api/auth/register').send({
        name: 'Attacker',
        email: 'attacker@example.com',
        password: 'StrongPassword123',
        role: 'ADMIN'
      });

      expect(res.status).toBe(201);
      expect(res.body.data.user.role).toBe('USER');
    });

    it('rejects duplicate email with 409', async () => {
      await request(app).post('/api/auth/register').send({
        name: 'Vishal',
        email: 'dup@example.com',
        password: 'StrongPassword123'
      });

      const res = await request(app).post('/api/auth/register').send({
        name: 'Another',
        email: 'dup@example.com',
        password: 'StrongPassword123'
      });

      expect(res.status).toBe(409);
      expect(res.body).toMatchObject({
        success: false,
        code: 'EMAIL_ALREADY_EXISTS'
      });
    });

    it('rejects invalid email format with 400', async () => {
      const res = await request(app).post('/api/auth/register').send({
        name: 'Vishal',
        email: 'not-an-email',
        password: 'StrongPassword123'
      });

      expect(res.status).toBe(400);
      expect(res.body).toMatchObject({
        success: false,
        code: 'VALIDATION_ERROR'
      });
    });

    it('rejects weak/short password with 400', async () => {
      const res = await request(app).post('/api/auth/register').send({
        name: 'Vishal',
        email: 'weak@example.com',
        password: '123'
      });

      expect(res.status).toBe(400);
      expect(res.body).toMatchObject({
        success: false,
        code: 'VALIDATION_ERROR'
      });
    });
  });

  describe('POST /api/auth/login', () => {
    beforeEach(async () => {
      await request(app).post('/api/auth/register').send({
        name: 'Vishal',
        email: 'login@example.com',
        password: 'StrongPassword123'
      });
    });

    it('logs in existing user with valid credentials and returns JWT', async () => {
      const res = await request(app).post('/api/auth/login').send({
        email: 'login@example.com',
        password: 'StrongPassword123'
      });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.user).toMatchObject({
        name: 'Vishal',
        email: 'login@example.com',
        role: 'USER'
      });
      expect(res.body.data.user.passwordHash).toBeUndefined();
      expect(res.body.data.accessToken).toEqual(expect.any(String));
    });

    it('rejects incorrect password with 401', async () => {
      const res = await request(app).post('/api/auth/login').send({
        email: 'login@example.com',
        password: 'WrongPassword123'
      });

      expect(res.status).toBe(401);
      expect(res.body).toMatchObject({
        success: false,
        code: 'INVALID_CREDENTIALS'
      });
    });

    it('rejects non-existent user with 401', async () => {
      const res = await request(app).post('/api/auth/login').send({
        email: 'missing@example.com',
        password: 'StrongPassword123'
      });

      expect(res.status).toBe(401);
      expect(res.body).toMatchObject({
        success: false,
        code: 'INVALID_CREDENTIALS'
      });
    });
  });

  describe('Protected routes & Role authorization middleware', () => {
    function createProtectedTestApp() {
      const testApp = express();
      testApp.use(express.json());
      testApp.get('/protected', authenticate, (req, res) => {
        res.status(200).json({ success: true, data: { user: req.user } });
      });
      testApp.get('/admin-only', authenticate, authorize('ADMIN'), (req, res) => {
        res.status(200).json({ success: true, data: { user: req.user } });
      });
      testApp.get('/user-or-admin', authenticate, authorize('USER', 'ADMIN'), (req, res) => {
        res.status(200).json({ success: true, data: { user: req.user } });
      });
      testApp.use(errorHandler);
      return testApp;
    }

    it('rejects missing Authorization header with 401', async () => {
      const testApp = createProtectedTestApp();
      const res = await request(testApp).get('/protected');

      expect(res.status).toBe(401);
      expect(res.body).toMatchObject({
        success: false,
        code: 'UNAUTHENTICATED'
      });
    });

    it('rejects expired JWT with 401', async () => {
      const testApp = createProtectedTestApp();
      const expiredToken = jwt.sign(
        {
          userId: '11111111-1111-1111-1111-111111111111',
          email: 'user@example.com',
          role: 'USER'
        },
        env.JWT_SECRET,
        { expiresIn: -10 }
      );

      const res = await request(testApp)
        .get('/protected')
        .set('Authorization', `Bearer ${expiredToken}`);

      expect(res.status).toBe(401);
      expect(res.body).toMatchObject({
        success: false,
        code: 'UNAUTHENTICATED'
      });
    });

    it('allows authenticated USER on /user-or-admin and forbids on /admin-only', async () => {
      const registerRes = await request(app).post('/api/auth/register').send({
        name: 'Regular User',
        email: 'regular@example.com',
        password: 'StrongPassword123'
      });
      const userToken = registerRes.body.data.accessToken as string;

      const testApp = createProtectedTestApp();

      const userAllowedRes = await request(testApp)
        .get('/user-or-admin')
        .set('Authorization', `Bearer ${userToken}`);
      expect(userAllowedRes.status).toBe(200);

      const adminForbiddenRes = await request(testApp)
        .get('/admin-only')
        .set('Authorization', `Bearer ${userToken}`);
      expect(adminForbiddenRes.status).toBe(403);
      expect(adminForbiddenRes.body).toMatchObject({
        success: false,
        code: 'FORBIDDEN'
      });
    });

    it('allows ADMIN user on /admin-only', async () => {
      const passwordHash = await hashPassword('AdminPassword123');
      await prisma.user.create({
        data: {
          name: 'Admin User',
          email: 'admin@example.com',
          passwordHash,
          role: 'ADMIN'
        }
      });

      const loginRes = await request(app).post('/api/auth/login').send({
        email: 'admin@example.com',
        password: 'AdminPassword123'
      });
      const adminToken = loginRes.body.data.accessToken as string;

      const testApp = createProtectedTestApp();
      const res = await request(testApp)
        .get('/admin-only')
        .set('Authorization', `Bearer ${adminToken}`);

      expect(res.status).toBe(200);
      expect(res.body.data.user.role).toBe('ADMIN');
    });
  });
});
