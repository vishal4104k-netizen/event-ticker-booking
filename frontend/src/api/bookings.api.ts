import { BookingItem, BookingWithEvent } from '../types';
import { apiRequest } from './client';

export function bookTickets(
  eventId: string,
  tickets: number,
  token: string,
  idempotencyKey?: string
): Promise<BookingItem> {
  return apiRequest<BookingItem>(
    `/api/events/${eventId}/book`,
    {
      method: 'POST',
      headers: idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : undefined,
      body: JSON.stringify({ tickets })
    },
    token
  );
}

export function getMyBookings(token: string): Promise<BookingWithEvent[]> {
  return apiRequest<BookingWithEvent[]>('/api/bookings/me', {}, token);
}

export function getBookingById(bookingId: string, token: string): Promise<BookingWithEvent> {
  return apiRequest<BookingWithEvent>(`/api/bookings/${bookingId}`, {}, token);
}

export function cancelBooking(bookingId: string, token: string): Promise<BookingItem> {
  return apiRequest<BookingItem>(
    `/api/bookings/${bookingId}/cancel`,
    {
      method: 'POST'
    },
    token
  );
}
