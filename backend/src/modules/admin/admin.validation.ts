import { z } from 'zod';

export const adminBookingsQuerySchema = z.object({
  q: z.string().trim().min(1).optional(),
  eventId: z.string().uuid().optional(),
  status: z.enum(['PENDING', 'CONFIRMED', 'EXPIRED', 'CANCELLED', 'PAYMENT_FAILED']).optional(),
  startDate: z.string().datetime().optional(),
  endDate: z.string().datetime().optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20)
});

export const userIdParamSchema = z.object({
  id: z.string().uuid('Invalid user ID')
});

export const updateUserRoleSchema = z.object({
  role: z.enum(['USER', 'ADMIN', 'SUPER_ADMIN'])
});

export type AdminBookingsQuery = z.infer<typeof adminBookingsQuerySchema>;
export type UpdateUserRoleInput = z.infer<typeof updateUserRoleSchema>;
