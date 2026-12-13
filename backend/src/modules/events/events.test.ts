import { describe, it, expect } from 'vitest';
import { createEventSchema, updateEventSchema } from './events.validation';

describe('Event Validation Schemas (Unit)', () => {
  const validPayload = {
    eventCode: 'CONCERT-001',
    name: 'Live Music Concert',
    description: 'A live music event',
    venue: 'Ahmedabad Arena',
    category: 'concert',
    startsAt: '2027-03-20T18:00:00Z',
    endsAt: '2027-03-20T22:00:00Z',
    ticketPrice: '1500.00',
    totalSeats: 500
  };

  it('accepts a valid create event payload', () => {
    const parsed = createEventSchema.safeParse(validPayload);
    expect(parsed.success).toBe(true);
  });

  it('rejects when endsAt is before or equal to startsAt', () => {
    const parsed = createEventSchema.safeParse({
      ...validPayload,
      endsAt: '2027-03-20T18:00:00Z'
    });
    expect(parsed.success).toBe(false);
  });

  it('rejects non-positive ticketPrice', () => {
    const parsed = createEventSchema.safeParse({
      ...validPayload,
      ticketPrice: '0.00'
    });
    expect(parsed.success).toBe(false);
  });

  it('rejects negative or zero totalSeats', () => {
    const parsed = createEventSchema.safeParse({
      ...validPayload,
      totalSeats: -5
    });
    expect(parsed.success).toBe(false);
  });

  it('allows partial updates in updateEventSchema', () => {
    const parsed = updateEventSchema.safeParse({
      name: 'Updated Concert Name',
      ticketPrice: '1750.50'
    });
    expect(parsed.success).toBe(true);
  });

  it('defaults minSeatsPerBooking to 6 and maxSeatsPerUser to 10', () => {
    const parsed = createEventSchema.safeParse(validPayload);
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.minSeatsPerBooking).toBe(6);
      expect(parsed.data.maxSeatsPerUser).toBe(10);
    }
  });

  it('rejects maxSeatsPerUser less than minSeatsPerBooking', () => {
    const parsed = createEventSchema.safeParse({
      ...validPayload,
      minSeatsPerBooking: 6,
      maxSeatsPerUser: 4
    });
    expect(parsed.success).toBe(false);
  });
});
