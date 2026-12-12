import request from 'supertest';
import { describe, it, expect } from 'vitest';
import { createApp } from '../../src/app';

describe('Health Check & Foundation API', () => {
  it('GET /health returns 200 with service status payload', async () => {
    const app = createApp();
    const response = await request(app).get('/health');

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      success: true,
      message: 'Service is healthy',
      data: {
        status: 'ok'
      }
    });
    expect(response.body.data.timestamp).toBeDefined();
  });

  it('GET /unknown-route returns 404 with standard error format', async () => {
    const app = createApp();
    const response = await request(app).get('/api/does-not-exist');

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      success: false,
      message: 'Route not found',
      code: 'NOT_FOUND'
    });
  });
});
