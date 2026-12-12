import request from 'supertest';
import { describe, it, expect } from 'vitest';
import { createApp } from '../../src/app';

describe('OpenAPI / Swagger Documentation (Integration)', () => {
  const app = createApp();

  it('GET /api-docs.json returns OpenAPI 3.0 specification covering all routes', async () => {
    const res = await request(app).get('/api-docs.json');

    expect(res.status).toBe(200);
    expect(res.body.openapi).toMatch(/^3\.0/);
    expect(res.body.paths).toHaveProperty('/api/auth/register');
    expect(res.body.paths).toHaveProperty('/api/auth/login');
    expect(res.body.paths).toHaveProperty('/api/events');
    expect(res.body.paths).toHaveProperty('/api/events/search');
    expect(res.body.paths).toHaveProperty('/api/events/{id}');
    expect(res.body.paths).toHaveProperty('/api/events/{id}/add-seats');
    expect(res.body.paths).toHaveProperty('/api/events/{id}/book');
    expect(res.body.paths).toHaveProperty('/api/bookings/me');
    expect(res.body.paths).toHaveProperty('/api/bookings/{id}/cancel');
  });

  it('GET /api-docs/ serves Swagger UI HTML', async () => {
    const res = await request(app).get('/api-docs/');
    expect(res.status).toBe(200);
    expect(res.text).toContain('Swagger UI');
  });
});
