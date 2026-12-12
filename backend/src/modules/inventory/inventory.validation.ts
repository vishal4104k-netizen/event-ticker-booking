import { z } from 'zod';

export const addSeatsSchema = z.object({
  seats: z.number().int('seats must be an integer').min(1, 'seats must be at least 1')
});

export type AddSeatsInput = z.infer<typeof addSeatsSchema>;
