import { z } from 'zod';

const priceSchema = z
  .union([z.string(), z.number()])
  .transform((val) => String(val).trim())
  .refine((val) => /^\d+(\.\d{1,2})?$/.test(val) && Number(val) > 0, {
    message: 'price must be a positive decimal'
  });

export const configureSeatsSchema = z.object({
  rows: z
    .array(
      z.object({
        rowLabel: z.string().trim().min(1).max(10),
        count: z.number().int().min(1).max(50),
        category: z.enum(['VIP', 'PREMIUM', 'STANDARD']),
        price: priceSchema
      })
    )
    .min(1, 'At least one row configuration is required')
});

export const holdSeatsSchema = z.object({
  eventId: z.string().uuid('Invalid event ID'),
  seatIds: z
    .array(z.string().uuid('Invalid seat ID'))
    .min(1, 'Select at least one seat')
    .max(10, 'Maximum 10 seats can be held at once')
});

export const releaseSeatsSchema = z.object({
  bookingId: z.string().uuid('Invalid booking ID')
});

export type ConfigureSeatsInput = z.infer<typeof configureSeatsSchema>;
export type HoldSeatsInput = z.infer<typeof holdSeatsSchema>;
export type ReleaseSeatsInput = z.infer<typeof releaseSeatsSchema>;
