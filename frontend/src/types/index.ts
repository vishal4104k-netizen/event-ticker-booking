export type UserRole = 'USER' | 'ADMIN' | 'SUPER_ADMIN';
export type EventStatus = 'ACTIVE' | 'CANCELLED' | 'DELETED';
export type BookingStatus = 'PENDING' | 'CONFIRMED' | 'EXPIRED' | 'CANCELLED' | 'PAYMENT_FAILED';
export type SeatCategory = 'VIP' | 'PREMIUM' | 'STANDARD';
export type SeatStatus = 'AVAILABLE' | 'HELD' | 'BOOKED' | 'UNAVAILABLE';
export type PaymentStatus = 'CREATED' | 'PENDING' | 'SUCCESS' | 'FAILED' | 'REFUNDED';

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
  refreshToken?: string;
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
  minSeatsPerBooking: number;
  maxSeatsPerUser: number;
  imageUrl?: string | null;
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

export interface SeatItem {
  id: string;
  eventId: string;
  rowLabel: string;
  seatNumber: string;
  category: SeatCategory;
  price: string;
  status: SeatStatus;
  heldBy: string | null;
  holdExpiresAt: string | null;
  bookingId: string | null;
}

export interface TicketItem {
  id: string;
  ticketCode: string;
  bookingId: string;
  eventId: string;
  seatId: string | null;
  userId: string;
  seatNumber: string | null;
  category: string | null;
  qrPayload: string;
  issuedAt: string;
}

export interface PaymentItem {
  id: string;
  bookingId: string;
  userId: string;
  provider: string;
  providerOrderId: string;
  providerPaymentId: string | null;
  amount: string;
  currency: string;
  status: PaymentStatus;
  failureReason: string | null;
  createdAt: string;
  updatedAt: string;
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
  seats?: SeatItem[];
  tickets?: TicketItem[];
  payments?: PaymentItem[];
}

export interface HoldSeatsResponse {
  booking: BookingItem;
  seats: SeatItem[];
  holdToken: string;
  holdExpiresAt: string;
}

export interface AdminDashboardStats {
  totalEvents: number;
  totalBookings: number;
  confirmedBookings: number;
  totalRevenue: string;
  totalSeats: number;
  availableSeats: number;
  bookedSeats: number;
}

export interface AdminEventReport {
  eventId: string;
  eventCode: string;
  name: string;
  venue: string;
  startsAt: string;
  totalSeats: number;
  availableSeats: number;
  bookedSeats: number;
  confirmedBookings: number;
  revenue: string;
}

export interface AuditLogItem {
  id: string;
  actorId: string | null;
  action: string;
  targetType: string;
  targetId: string | null;
  metadata: unknown;
  createdAt: string;
  actor?: { id: string; name: string; email: string; role: UserRole } | null;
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
