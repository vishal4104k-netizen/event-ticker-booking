import { EventItem, PaginatedEvents } from '../types';
import { apiRequest } from './client';

export interface SearchEventsParams {
  q?: string;
  category?: string;
  venue?: string;
  startDate?: string;
  endDate?: string;
  minPrice?: string;
  maxPrice?: string;
  page?: number;
  limit?: number;
  sortBy?: 'startsAt' | 'ticketPrice' | 'name' | 'createdAt';
  sortOrder?: 'asc' | 'desc';
}

export interface CreateEventPayload {
  eventCode: string;
  name: string;
  description: string;
  venue: string;
  category: string;
  startsAt: string;
  endsAt: string;
  ticketPrice: string;
  totalSeats: number;
  minSeatsPerBooking?: number;
  maxSeatsPerUser?: number;
}

export type UpdateEventPayload = Partial<CreateEventPayload>;

export function searchEvents(params: SearchEventsParams = {}): Promise<PaginatedEvents> {
  const qs = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== '') {
      qs.set(key, String(value));
    }
  });
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  return apiRequest<PaginatedEvents>(`/api/events/search${suffix}`);
}

export function getEventById(id: string): Promise<EventItem> {
  return apiRequest<EventItem>(`/api/events/${id}`);
}

export function createEvent(payload: CreateEventPayload, token: string): Promise<EventItem> {
  return apiRequest<EventItem>(
    '/api/events',
    {
      method: 'POST',
      body: JSON.stringify(payload)
    },
    token
  );
}

export function updateEvent(
  id: string,
  payload: UpdateEventPayload,
  token: string
): Promise<EventItem> {
  return apiRequest<EventItem>(
    `/api/events/${id}`,
    {
      method: 'PUT',
      body: JSON.stringify(payload)
    },
    token
  );
}

export function deleteEvent(
  id: string,
  token: string
): Promise<{ deleted: boolean; softDeleted: boolean }> {
  return apiRequest<{ deleted: boolean; softDeleted: boolean }>(
    `/api/events/${id}`,
    {
      method: 'DELETE'
    },
    token
  );
}

export function addEventSeats(id: string, seats: number, token: string): Promise<EventItem> {
  return apiRequest<EventItem>(
    `/api/events/${id}/add-seats`,
    {
      method: 'POST',
      body: JSON.stringify({ seats })
    },
    token
  );
}
