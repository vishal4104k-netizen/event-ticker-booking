import { z } from 'zod';

export const createOrderSchema = z.object({
  bookingId: z.string().uuid('Invalid booking ID')
});

export const verifyPaymentSchema = z.object({
  bookingId: z.string().uuid('Invalid booking ID'),
  orderId: z.string().min(1, 'orderId is required'),
  paymentId: z.string().min(1, 'paymentId is required'),
  signature: z.string().min(1, 'signature is required'),
  simulateFailure: z.boolean().optional()
});

export type CreateOrderInput = z.infer<typeof createOrderSchema>;
export type VerifyPaymentInput = z.infer<typeof verifyPaymentSchema>;
