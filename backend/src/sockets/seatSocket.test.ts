import { describe, it, expect } from 'vitest';
import { emitSeatUpdate } from './seatSocket';

describe('SeatSocket (Unit)', () => {
  it('safely no-ops when Socket.IO server is not initialized', () => {
    expect(() =>
      emitSeatUpdate('event-123', { action: 'seat:held', seatIds: ['s1'] })
    ).not.toThrow();
  });
});
