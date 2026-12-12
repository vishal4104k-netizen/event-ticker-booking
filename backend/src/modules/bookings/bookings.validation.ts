import { z } from 'zod';

export const bookTicketsSchema = z.object({
  tickets: z
    .number()
    .int('Ticket quantity must be an integer')
    .min(1, 'Ticket quantity must be at least 1')
});

export type BookTicketsInput = z.infer<typeof bookTicketsSchema>;
