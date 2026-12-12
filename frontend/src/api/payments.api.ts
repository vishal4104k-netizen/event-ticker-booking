import { BookingItem, PaymentItem, TicketItem } from '../types';
import { apiRequest } from './client';

export interface CreateOrderResponse {
  payment: PaymentItem;
  orderId: string;
  amount: string;
  currency: string;
  keyId: string;
}

export interface VerifyPaymentResponse {
  booking: BookingItem;
  payment: PaymentItem;
  tickets: TicketItem[];
}

export function createPaymentOrder(bookingId: string, token: string): Promise<CreateOrderResponse> {
  return apiRequest<CreateOrderResponse>(
    '/api/payments/create-order',
    {
      method: 'POST',
      body: JSON.stringify({ bookingId })
    },
    token
  );
}

export function verifyPayment(
  payload: {
    bookingId: string;
    orderId: string;
    paymentId: string;
    signature: string;
    simulateFailure?: boolean;
  },
  token: string
): Promise<VerifyPaymentResponse> {
  return apiRequest<VerifyPaymentResponse>(
    '/api/payments/verify',
    {
      method: 'POST',
      body: JSON.stringify(payload)
    },
    token
  );
}
