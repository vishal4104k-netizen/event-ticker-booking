import { describe, it, expect } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { AuthProvider } from '../features/auth/AuthContext';
import { AppRoutes } from '../routes/AppRoutes';

function renderAt(initialRoute = '/') {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } }
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <MemoryRouter initialEntries={[initialRoute]}>
          <AppRoutes />
        </MemoryRouter>
      </AuthProvider>
    </QueryClientProvider>
  );
}

describe('EventPass Frontend Integration', () => {
  it('renders upcoming events and Sold Out badge on dashboard', async () => {
    renderAt('/');

    expect(await screen.findByText('Live Music Concert')).toBeInTheDocument();
    expect(screen.getByText('Sold Out Tech Summit')).toBeInTheDocument();
    expect(screen.getByText('Sold Out')).toBeInTheDocument();
  });

  it('filters events when typing in search input', async () => {
    const user = userEvent.setup();
    renderAt('/');

    await screen.findByText('Live Music Concert');
    const searchInput = screen.getByPlaceholderText(/Concert, Arena/i);
    await user.type(searchInput, 'Ahmedabad');

    await waitFor(() => {
      expect(screen.getByText('Live Music Concert')).toBeInTheDocument();
      expect(screen.queryByText('Sold Out Tech Summit')).not.toBeInTheDocument();
    });
  });

  it('allows user to sign in and book tickets on EventDetailPage', async () => {
    const user = userEvent.setup();
    renderAt('/login');

    await user.type(screen.getByLabelText(/Email address/i), 'user@example.com');
    await user.type(screen.getByLabelText(/Password/i), 'StrongPassword123');
    await user.click(screen.getByRole('button', { name: /Sign In/i }));

    expect(await screen.findByText('Live Music Concert')).toBeInTheDocument();

    await user.click(screen.getAllByRole('link', { name: /Book Tickets/i })[0]!);
    expect(await screen.findByText(/Confirm Booking/i)).toBeInTheDocument();

    const qtyInput = screen.getByLabelText(/Number of Tickets/i);
    await user.clear(qtyInput);
    await user.type(qtyInput, '2');
    await user.click(screen.getByRole('button', { name: /Confirm Booking/i }));

    expect(await screen.findByText('Booking Confirmed!')).toBeInTheDocument();
    expect(screen.getByText('BK-CONFIRMED99')).toBeInTheDocument();
  });

  it('allows authenticated user to view My Bookings and cancel a booking', async () => {
    localStorage.setItem(
      'event_booking_auth',
      JSON.stringify({
        user: { id: 'u-1', name: 'Vishal', email: 'user@example.com', role: 'USER' },
        token: 'mock-jwt-token'
      })
    );

    const user = userEvent.setup();
    renderAt('/my-bookings');

    expect(await screen.findByText('BK-DEMO001')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Cancel Booking/i }));

    expect(await screen.findByText(/cancelled and seats restored/i)).toBeInTheDocument();
  });

  it('displays interactive seat map and allows selecting an available seat and holding it for checkout', async () => {
    localStorage.setItem(
      'event_booking_auth',
      JSON.stringify({
        user: { id: 'u-1', name: 'Vishal', email: 'user@example.com', role: 'USER' },
        token: 'mock-jwt-token'
      })
    );

    const user = userEvent.setup();
    renderAt('/events/11111111-1111-1111-1111-111111111111');

    const seatA1 = await screen.findByRole('button', { name: /Seat A1 VIP AVAILABLE/i });
    const seatA2 = screen.getByRole('button', { name: /Seat A2 VIP BOOKED/i });
    expect(seatA2).toBeDisabled();

    await user.click(seatA1);
    await user.click(screen.getByRole('button', { name: /Continue to Booking/i }));

    expect(await screen.findByText(/Checkout & Payment/i)).toBeInTheDocument();
    expect(screen.getByText(/Time Remaining:/i)).toBeInTheDocument();
  });

  it('enforces minimum 6 seat requirement on EventDetailPage when configured', async () => {
    localStorage.setItem(
      'event_booking_auth',
      JSON.stringify({
        user: { id: 'u-1', name: 'Vishal', email: 'user@example.com', role: 'USER' },
        token: 'mock-jwt-token'
      })
    );

    const { server } = await import('./mswHandlers');
    const { http, HttpResponse } = await import('msw');
    const customEventId = '44444444-4444-4444-4444-444444444444';

    server.use(
      http.get(`http://localhost:4000/api/events/${customEventId}`, () =>
        HttpResponse.json({
          success: true,
          message: 'Event details retrieved',
          data: {
            id: customEventId,
            eventCode: 'MIN6-001',
            name: 'Group Concert',
            description: 'Minimum 6 seats required.',
            venue: 'Stadium',
            category: 'concert',
            startsAt: '2027-05-01T18:00:00.000Z',
            endsAt: '2027-05-01T22:00:00.000Z',
            ticketPrice: '500.00',
            totalSeats: 50,
            availableSeats: 50,
            minSeatsPerBooking: 6,
            maxSeatsPerUser: 8,
            status: 'ACTIVE',
            createdAt: '2026-12-12T10:00:00.000Z',
            updatedAt: '2026-12-12T10:00:00.000Z'
          }
        })
      ),
      http.get(`http://localhost:4000/api/events/${customEventId}/seats`, () =>
        HttpResponse.json({
          success: true,
          message: 'Seats retrieved',
          data: Array.from({ length: 7 }, (_, i) => ({
            id: `seat-${i + 1}`,
            eventId: customEventId,
            rowLabel: 'A',
            seatNumber: `A${i + 1}`,
            category: 'STANDARD',
            price: '500.00',
            status: 'AVAILABLE',
            heldBy: null,
            holdExpiresAt: null,
            bookingId: null
          }))
        })
      )
    );

    const user = userEvent.setup();
    renderAt(`/events/${customEventId}`);

    const seatA1 = await screen.findByRole('button', { name: /Seat A1 STANDARD AVAILABLE/i });
    await user.click(seatA1);

    expect(await screen.findByText(/Select at least 6 seats to continue/i)).toBeInTheDocument();
    const continueBtn = screen.getByRole('button', { name: /Continue to Booking/i });
    expect(continueBtn).toBeDisabled();

    for (let i = 2; i <= 6; i++) {
      await user.click(screen.getByRole('button', { name: new RegExp(`Seat A${i} STANDARD AVAILABLE`, 'i') }));
    }

    expect(continueBtn).toBeEnabled();
  });
});
