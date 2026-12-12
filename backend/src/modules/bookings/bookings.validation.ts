import { z } from 'zod';

export const bookTicketsSchema = z.object({
  tickets: z
    .number()
    .int('Ticket quantity must be an integer')
    .min(1, 'Ticket quantity must be at least 1')
});

export const bookingIdParamSchema = z.object({
  id: z.string().uuid('Invalid booking ID')
});

export type BookTicketsInput = z.infer<typeof bookTicketsSchema>;
