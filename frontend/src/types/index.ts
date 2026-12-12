export type UserRole = 'USER' | 'ADMIN';
export type EventStatus = 'ACTIVE' | 'CANCELLED' | 'DELETED';
export type BookingStatus = 'CONFIRMED' | 'CANCELLED';

export interface User {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  createdAt?: string;
}

export interface AuthResponseData {
  user: User;
  accessToken: string;
}

export interface EventItem {
  id: string;
  eventCode: string;
  name: string;
  description: string;
  venue: string;
  category: string;
  startsAt: string;
  endsAt: string;
  ticketPrice: string;
  totalSeats: number;
  availableSeats: number;
  status: EventStatus;
  createdAt: string;
  updatedAt: string;
}

export interface PaginatedEvents {
  items: EventItem[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export interface BookingItem {
  id: string;
  bookingReference: string;
  userId: string;
  eventId: string;
  ticketQuantity: number;
  unitPriceAtBooking: string;
  totalPrice: string;
  status: BookingStatus;
  createdAt: string;
  updatedAt: string;
}

export interface BookingWithEvent extends BookingItem {
  event: EventItem;
}

export interface ApiSuccessResponse<T> {
  success: true;
  message: string;
  data: T;
}

export interface ApiErrorResponse {
  success: false;
  message: string;
  code: string;
  details?: unknown;
}
