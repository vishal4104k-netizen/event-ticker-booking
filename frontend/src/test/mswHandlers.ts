import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { BookingWithEvent, EventItem } from '../types';

const BASE = 'http://localhost:4000';

export const mockEvents: EventItem[] = [
  {
    id: '11111111-1111-1111-1111-111111111111',
    eventCode: 'CONCERT-001',
    name: 'Live Music Concert',
    description: 'An unforgettable live concert experience.',
    venue: 'Ahmedabad Arena',
    category: 'concert',
    startsAt: '2027-03-20T18:00:00.000Z',
    endsAt: '2027-03-20T22:00:00.000Z',
    ticketPrice: '1500.00',
    totalSeats: 100,
    availableSeats: 42,
    minSeatsPerBooking: 1,
    maxSeatsPerUser: 10,
    status: 'ACTIVE',
    createdAt: '2026-12-12T10:00:00.000Z',
    updatedAt: '2026-12-12T10:00:00.000Z'
  },
  {
    id: '22222222-2222-2222-2222-222222222222',
    eventCode: 'TECH-002',
    name: 'Sold Out Tech Summit',
    description: 'Engineering summit.',
    venue: 'Bengaluru Center',
    category: 'conference',
    startsAt: '2027-04-10T09:00:00.000Z',
    endsAt: '2027-04-10T18:00:00.000Z',
    ticketPrice: '2500.00',
    totalSeats: 200,
    availableSeats: 0,
    minSeatsPerBooking: 6,
    maxSeatsPerUser: 10,
    status: 'ACTIVE',
    createdAt: '2026-12-12T10:00:00.000Z',
    updatedAt: '2026-12-12T10:00:00.000Z'
  }
];

export const mockBookings: BookingWithEvent[] = [
  {
    id: '33333333-3333-3333-3333-333333333333',
    bookingReference: 'BK-DEMO001',
    userId: 'u-1',
    eventId: mockEvents[0]!.id,
    ticketQuantity: 2,
    unitPriceAtBooking: '1500.00',
    totalPrice: '3000.00',
    status: 'CONFIRMED',
    createdAt: '2026-12-12T11:00:00.000Z',
    updatedAt: '2026-12-12T11:00:00.000Z',
    event: mockEvents[0]!
  }
];

export const handlers = [
  http.post(`${BASE}/api/auth/login`, async () => {
    return HttpResponse.json({
      success: true,
      message: 'Login successful',
      data: {
        user: {
          id: 'u-1',
          name: 'Vishal',
          email: 'user@example.com',
          role: 'USER'
        },
        accessToken: 'mock-jwt-token'
      }
    });
  }),

  http.post(`${BASE}/api/auth/register`, async () => {
    return HttpResponse.json(
      {
        success: true,
        message: 'User registered successfully',
        data: {
          user: {
            id: 'u-2',
            name: 'New User',
            email: 'new@example.com',
            role: 'USER'
          },
          accessToken: 'mock-jwt-token'
        }
      },
      { status: 201 }
    );
  }),

  http.get(`${BASE}/api/events/search`, ({ request }) => {
    const url = new URL(request.url);
    const q = url.searchParams.get('q')?.toLowerCase() ?? '';
    const filtered = q
      ? mockEvents.filter(
          (e) => e.name.toLowerCase().includes(q) || e.venue.toLowerCase().includes(q)
        )
      : mockEvents;

    return HttpResponse.json({
      success: true,
      message: 'Events retrieved successfully',
      data: {
        items: filtered,
        pagination: {
          page: 1,
          limit: 9,
          total: filtered.length,
          totalPages: 1
        }
      }
    });
  }),

  http.get(`${BASE}/api/events/:id`, ({ params }) => {
    const found = mockEvents.find((e) => e.id === params.id);
    if (!found) {
      return HttpResponse.json(
        { success: false, message: 'Event not found', code: 'EVENT_NOT_FOUND' },
        { status: 404 }
      );
    }
    return HttpResponse.json({
      success: true,
      message: 'Event retrieved successfully',
      data: found
    });
  }),

  http.post(`${BASE}/api/events/:id/book`, async ({ params }) => {
    return HttpResponse.json(
      {
        success: true,
        message: 'Booking confirmed',
        data: {
          id: '44444444-4444-4444-4444-444444444444',
          bookingReference: 'BK-CONFIRMED99',
          userId: 'u-1',
          eventId: params.id,
          ticketQuantity: 2,
          unitPriceAtBooking: '1500.00',
          totalPrice: '3000.00',
          status: 'CONFIRMED',
          createdAt: '2026-12-12T12:00:00.000Z',
          updatedAt: '2026-12-12T12:00:00.000Z'
        }
      },
      { status: 201 }
    );
  }),

  http.get(`${BASE}/api/bookings/me`, () => {
    return HttpResponse.json({
      success: true,
      message: 'Bookings retrieved successfully',
      data: mockBookings
    });
  }),

  http.post(`${BASE}/api/bookings/:id/cancel`, ({ params }) => {
    return HttpResponse.json({
      success: true,
      message: 'Booking cancelled successfully',
      data: {
        ...mockBookings[0],
        id: params.id,
        status: 'CANCELLED'
      }
    });
  }),

  http.get(`${BASE}/api/events/:id/seats`, ({ params }) => {
    return HttpResponse.json({
      success: true,
      message: 'Event seats retrieved successfully',
      data: [
        {
          id: 'seat-a1',
          eventId: params.id,
          rowLabel: 'A',
          seatNumber: 'A1',
          category: 'VIP',
          price: '2250.00',
          status: 'AVAILABLE',
          heldBy: null,
          holdExpiresAt: null,
          bookingId: null
        },
        {
          id: 'seat-a2',
          eventId: params.id,
          rowLabel: 'A',
          seatNumber: 'A2',
          category: 'VIP',
          price: '2250.00',
          status: 'BOOKED',
          heldBy: null,
          holdExpiresAt: null,
          bookingId: 'b-old'
        }
      ]
    });
  }),

  http.post(`${BASE}/api/bookings/hold`, async ({ request }) => {
    const body = (await request.json()) as { eventId: string; seatIds: string[] };
    const holdExpiresAt = new Date(Date.now() + 300_000).toISOString();
    return HttpResponse.json(
      {
        success: true,
        message: 'Seats held for 5 minutes',
        data: {
          booking: {
            id: '55555555-5555-5555-5555-555555555555',
            bookingReference: 'BK-HOLD001',
            userId: 'u-1',
            eventId: body.eventId,
            ticketQuantity: body.seatIds.length,
            unitPriceAtBooking: '2250.00',
            totalPrice: '2250.00',
            status: 'PENDING',
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString()
          },
          seats: [
            {
              id: 'seat-a1',
              eventId: body.eventId,
              rowLabel: 'A',
              seatNumber: 'A1',
              category: 'VIP',
              price: '2250.00',
              status: 'HELD',
              heldBy: 'u-1',
              holdExpiresAt,
              bookingId: '55555555-5555-5555-5555-555555555555'
            }
          ],
          holdToken: 'tok-1',
          holdExpiresAt
        }
      },
      { status: 201 }
    );
  }),

  http.get(`${BASE}/api/bookings/:id`, ({ params }) => {
    return HttpResponse.json({
      success: true,
      message: 'Booking retrieved successfully',
      data: {
        ...mockBookings[0],
        id: params.id,
        status: 'PENDING',
        seats: [
          {
            id: 'seat-a1',
            eventId: mockEvents[0]!.id,
            rowLabel: 'A',
            seatNumber: 'A1',
            category: 'VIP',
            price: '2250.00',
            status: 'HELD',
            heldBy: 'u-1',
            holdExpiresAt: new Date(Date.now() + 300_000).toISOString(),
            bookingId: params.id
          }
        ]
      }
    });
  })
];

export const server = setupServer(...handlers);
