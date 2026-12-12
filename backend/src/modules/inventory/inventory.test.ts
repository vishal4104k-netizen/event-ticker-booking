import { describe, it, expect } from 'vitest';
import { addSeatsSchema } from './inventory.validation';

describe('Inventory Validation (Unit)', () => {
  it('accepts positive integer seats', () => {
    expect(addSeatsSchema.safeParse({ seats: 50 }).success).toBe(true);
  });

  it('rejects zero, negative, or decimal seats', () => {
    expect(addSeatsSchema.safeParse({ seats: 0 }).success).toBe(false);
    expect(addSeatsSchema.safeParse({ seats: -10 }).success).toBe(false);
    expect(addSeatsSchema.safeParse({ seats: 2.5 }).success).toBe(false);
  });
});
