import { describe, it, expect } from 'vitest';
import { Prisma } from '@prisma/client';
import { bookTicketsSchema } from './bookings.validation';
import { calculateBookingTotal } from './bookings.service';

describe('Booking Validation & Pricing (Unit)', () => {
  it('accepts positive integer ticket quantities', () => {
    expect(bookTicketsSchema.safeParse({ tickets: 1 }).success).toBe(true);
    expect(bookTicketsSchema.safeParse({ tickets: 5 }).success).toBe(true);
  });

  it('rejects zero, negative, and decimal ticket quantities', () => {
    expect(bookTicketsSchema.safeParse({ tickets: 0 }).success).toBe(false);
    expect(bookTicketsSchema.safeParse({ tickets: -2 }).success).toBe(false);
    expect(bookTicketsSchema.safeParse({ tickets: 1.5 }).success).toBe(false);
  });

  it('calculates total price with Decimal precision without floating-point drift', () => {
    const unitPrice = new Prisma.Decimal('19.99');
    const total = calculateBookingTotal(unitPrice, 3);
    expect(total.toFixed(2)).toBe('59.97');
  });
});
