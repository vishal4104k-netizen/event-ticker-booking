import request from 'supertest';
import { beforeEach, afterAll, describe, it, expect } from 'vitest';
import { createApp } from '../../src/app';
import { prisma, disconnectDatabase } from '../../src/config/database';
import { resetDatabase } from '../helpers/testDb';

describe('Event Search & Filtering API (Integration)', () => {
  const app = createApp();

  beforeEach(async () => {
    await resetDatabase();

    await prisma.event.createMany({
      data: [
        {
          eventCode: 'CON-001',
          name: 'Arijit Live Concert',
          description: 'Musical night',
          venue: 'Ahmedabad Arena',
          category: 'concert',
          startsAt: new Date('2027-03-10T18:00:00.000Z'),
          endsAt: new Date('2027-03-10T22:00:00.000Z'),
          ticketPrice: '1500.00',
          totalSeats: 500,
          availableSeats: 500,
          status: 'ACTIVE'
        },
        {
          eventCode: 'TECH-001',
          name: 'Cloud Native Summit',
          description: 'Tech conference',
          venue: 'Bengaluru Convention Center',
          category: 'conference',
          startsAt: new Date('2027-04-15T09:00:00.000Z'),
          endsAt: new Date('2027-04-15T18:00:00.000Z'),
          ticketPrice: '2500.00',
          totalSeats: 300,
          availableSeats: 300,
          status: 'ACTIVE'
        },
        {
          eventCode: 'COM-001',
          name: 'Standup Comedy Night',
          description: 'Laugh out loud',
          venue: 'Mumbai Theater',
          category: 'comedy',
          startsAt: new Date('2027-05-20T20:00:00.000Z'),
          endsAt: new Date('2027-05-20T22:00:00.000Z'),
          ticketPrice: '750.00',
          totalSeats: 150,
          availableSeats: 150,
          status: 'ACTIVE'
        },
        {
          eventCode: 'PAST-001',
          name: 'Past Concert',
          description: 'Old event',
          venue: 'Ahmedabad Arena',
          category: 'concert',
          startsAt: new Date('2020-01-01T18:00:00.000Z'),
          endsAt: new Date('2020-01-01T21:00:00.000Z'),
          ticketPrice: '1000.00',
          totalSeats: 100,
          availableSeats: 100,
          status: 'ACTIVE'
        },
        {
          eventCode: 'DEL-001',
          name: 'Deleted Concert',
          description: 'Soft deleted event',
          venue: 'Ahmedabad Arena',
          category: 'concert',
          startsAt: new Date('2027-06-01T18:00:00.000Z'),
          endsAt: new Date('2027-06-01T21:00:00.000Z'),
          ticketPrice: '1200.00',
          totalSeats: 100,
          availableSeats: 100,
          status: 'DELETED'
        }
      ]
    });
  });

  afterAll(async () => {
    await disconnectDatabase();
  });

  it('searches by event name (case-insensitive)', async () => {
    const res = await request(app).get('/api/events/search').query({ q: 'arijit' });

    expect(res.status).toBe(200);
    expect(res.body.data.items).toHaveLength(1);
    expect(res.body.data.items[0].eventCode).toBe('CON-001');
  });

  it('searches by venue (case-insensitive)', async () => {
    const res = await request(app).get('/api/events/search').query({ venue: 'bengaluru' });

    expect(res.status).toBe(200);
    expect(res.body.data.items).toHaveLength(1);
    expect(res.body.data.items[0].eventCode).toBe('TECH-001');
  });

  it('filters by category', async () => {
    const res = await request(app).get('/api/events/search').query({ category: 'Comedy' });

    expect(res.status).toBe(200);
    expect(res.body.data.items).toHaveLength(1);
    expect(res.body.data.items[0].eventCode).toBe('COM-001');
  });

  it('filters by date range', async () => {
    const res = await request(app).get('/api/events/search').query({
      startDate: '2027-04-01T00:00:00.000Z',
      endDate: '2027-04-30T23:59:59.000Z'
    });

    expect(res.status).toBe(200);
    expect(res.body.data.items).toHaveLength(1);
    expect(res.body.data.items[0].eventCode).toBe('TECH-001');
  });

  it('filters by minPrice and maxPrice', async () => {
    const minRes = await request(app).get('/api/events/search').query({ minPrice: '1500' });
    expect(minRes.status).toBe(200);
    expect(minRes.body.data.items).toHaveLength(2);

    const maxRes = await request(app).get('/api/events/search').query({ maxPrice: '1000' });
    expect(maxRes.status).toBe(200);
    expect(maxRes.body.data.items).toHaveLength(1);
    expect(maxRes.body.data.items[0].eventCode).toBe('COM-001');
  });

  it('supports combined filters and returns empty results when nothing matches', async () => {
    const matchRes = await request(app).get('/api/events/search').query({
      q: 'Arena',
      category: 'concert',
      minPrice: '1000',
      maxPrice: '2000'
    });
    expect(matchRes.status).toBe(200);
    expect(matchRes.body.data.items).toHaveLength(1);
    expect(matchRes.body.data.items[0].eventCode).toBe('CON-001');

    const emptyRes = await request(app).get('/api/events/search').query({
      category: 'concert',
      minPrice: '9000'
    });
    expect(emptyRes.status).toBe(200);
    expect(emptyRes.body.data.items).toHaveLength(0);
    expect(emptyRes.body.data.pagination.total).toBe(0);
  });

  it('supports pagination and sorting', async () => {
    const page1 = await request(app).get('/api/events/search').query({
      sortBy: 'ticketPrice',
      sortOrder: 'desc',
      page: '1',
      limit: '2'
    });

    expect(page1.status).toBe(200);
    expect(page1.body.data.items).toHaveLength(2);
    expect(page1.body.data.items[0].eventCode).toBe('TECH-001');
    expect(page1.body.data.items[1].eventCode).toBe('CON-001');
    expect(page1.body.data.pagination).toEqual({
      page: 1,
      limit: 2,
      total: 3,
      totalPages: 2
    });

    const page2 = await request(app).get('/api/events/search').query({
      sortBy: 'ticketPrice',
      sortOrder: 'desc',
      page: '2',
      limit: '2'
    });
    expect(page2.status).toBe(200);
    expect(page2.body.data.items).toHaveLength(1);
    expect(page2.body.data.items[0].eventCode).toBe('COM-001');
  });

  it('rejects invalid filter values with 400', async () => {
    const res = await request(app).get('/api/events/search').query({
      minPrice: '5000',
      maxPrice: '1000'
    });

    expect(res.status).toBe(400);
    expect(res.body.code).toBe('VALIDATION_ERROR');
  });
});
