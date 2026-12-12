import { describe, it, expect } from 'vitest';
import { searchEventsQuerySchema } from './events.validation';

describe('Event Search Query Validation (Unit)', () => {
  it('applies defaults for page, limit, sortBy, and sortOrder', () => {
    const parsed = searchEventsQuerySchema.parse({});
    expect(parsed.page).toBe(1);
    expect(parsed.limit).toBe(10);
    expect(parsed.sortBy).toBe('startsAt');
    expect(parsed.sortOrder).toBe('asc');
  });

  it('rejects minPrice greater than maxPrice', () => {
    const parsed = searchEventsQuerySchema.safeParse({
      minPrice: '2000',
      maxPrice: '1000'
    });
    expect(parsed.success).toBe(false);
  });

  it('rejects startDate after endDate', () => {
    const parsed = searchEventsQuerySchema.safeParse({
      startDate: '2027-05-10T00:00:00.000Z',
      endDate: '2027-05-01T00:00:00.000Z'
    });
    expect(parsed.success).toBe(false);
  });

  it('rejects invalid sortBy field', () => {
    const parsed = searchEventsQuerySchema.safeParse({
      sortBy: 'passwordHash'
    });
    expect(parsed.success).toBe(false);
  });
});
