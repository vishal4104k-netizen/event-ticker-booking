import { describe, it, expect } from 'vitest';
import jwt from 'jsonwebtoken';
import { hashPassword, verifyPassword } from './password';
import { signAccessToken, verifyAccessToken } from './jwt';
import { env } from '../../config/environment';

describe('Auth Utilities (Unit)', () => {
  describe('Password hashing', () => {
    it('hashes a password and verifies it correctly', async () => {
      const plain = 'StrongPassword123';
      const hashed = await hashPassword(plain);

      expect(hashed).not.toBe(plain);
      expect(hashed.length).toBeGreaterThan(20);
      await expect(verifyPassword(plain, hashed)).resolves.toBe(true);
      await expect(verifyPassword('WrongPassword123', hashed)).resolves.toBe(false);
    });
  });

  describe('JWT utilities', () => {
    it('signs and verifies an access token payload', () => {
      const token = signAccessToken({
        userId: '11111111-1111-1111-1111-111111111111',
        email: 'user@example.com',
        role: 'USER'
      });

      const decoded = verifyAccessToken(token);
      expect(decoded.userId).toBe('11111111-1111-1111-1111-111111111111');
      expect(decoded.email).toBe('user@example.com');
      expect(decoded.role).toBe('USER');
    });

    it('rejects an expired access token', () => {
      const expiredToken = jwt.sign(
        {
          userId: '11111111-1111-1111-1111-111111111111',
          email: 'user@example.com',
          role: 'USER'
        },
        env.JWT_SECRET,
        { expiresIn: -10 }
      );

      expect(() => verifyAccessToken(expiredToken)).toThrow();
    });

    it('rejects a tampered access token', () => {
      const token = signAccessToken({
        userId: '11111111-1111-1111-1111-111111111111',
        email: 'user@example.com',
        role: 'USER'
      });

      expect(() => verifyAccessToken(`${token}tampered`)).toThrow();
    });
  });
});
