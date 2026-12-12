import { HoldSeatsResponse, SeatCategory, SeatItem } from '../types';
import { apiRequest } from './client';

export function getEventSeats(eventId: string): Promise<SeatItem[]> {
  return apiRequest<SeatItem[]>(`/api/events/${eventId}/seats`);
}

export function configureSeatLayout(
  eventId: string,
  rows: Array<{ rowLabel: string; count: number; category: SeatCategory; price: string }>,
  token: string
): Promise<SeatItem[]> {
  return apiRequest<SeatItem[]>(
    `/api/events/${eventId}/seats/configure`,
    {
      method: 'POST',
      body: JSON.stringify({ rows })
    },
    token
  );
}

export function holdSeats(
  eventId: string,
  seatIds: string[],
  token: string
): Promise<HoldSeatsResponse> {
  return apiRequest<HoldSeatsResponse>(
    '/api/bookings/hold',
    {
      method: 'POST',
      body: JSON.stringify({ eventId, seatIds })
    },
    token
  );
}

export function releaseHeldSeats(bookingId: string, token: string): Promise<{ released: boolean }> {
  return apiRequest<{ released: boolean }>(
    '/api/bookings/release',
    {
      method: 'POST',
      body: JSON.stringify({ bookingId })
    },
    token
  );
}
