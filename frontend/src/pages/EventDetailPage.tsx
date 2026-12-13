import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Calendar, CheckCircle2, MapPin, Ticket } from 'lucide-react';
import { getEventById } from '../api/events.api';
import { bookTickets } from '../api/bookings.api';
import { holdSeats } from '../api/seats.api';
import { ApiClientError } from '../api/client';
import { useAuth } from '../features/auth/AuthContext';
import { SeatMap } from '../features/seats/SeatMap';
import { BookingItem, SeatItem } from '../types';
import { createIdempotencyKey, formatCurrency, formatDateTime } from '../utils/format';

export function EventDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { isAuthenticated, token } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [selectedSeats, setSelectedSeats] = useState<SeatItem[]>([]);
  const [tickets, setTickets] = useState<number>(1);
  const [confirmedBooking, setConfirmedBooking] = useState<BookingItem | null>(null);
  const [idempotencyKey, setIdempotencyKey] = useState<string>(() => createIdempotencyKey());

  const { data: event, isLoading, isError, error } = useQuery({
    queryKey: ['events', 'detail', id],
    queryFn: () => getEventById(id as string),
    enabled: Boolean(id)
  });

  const minSeats = event?.minSeatsPerBooking ?? 6;
  const maxSeats = event?.maxSeatsPerUser ?? 10;

  useEffect(() => {
    if (event?.minSeatsPerBooking) {
      setTickets(event.minSeatsPerBooking);
    }
  }, [event?.minSeatsPerBooking]);

  const holdMutation = useMutation({
    mutationFn: () =>
      holdSeats(
        id as string,
        selectedSeats.map((s) => s.id),
        token as string
      ),
    onSuccess: (holdResult) => {
      void queryClient.invalidateQueries({ queryKey: ['events', 'seats', id] });
      navigate(`/checkout/${holdResult.booking.id}`, { state: { holdResult, event } });
    }
  });

  const bookingMutation = useMutation({
    mutationFn: () => bookTickets(id as string, tickets, token as string, idempotencyKey),
    onSuccess: (booking) => {
      setConfirmedBooking(booking);
      setIdempotencyKey(createIdempotencyKey());
      void queryClient.invalidateQueries({ queryKey: ['events'] });
      void queryClient.invalidateQueries({ queryKey: ['bookings', 'me'] });
    }
  });

  const toggleSeat = (seat: SeatItem) => {
    setSelectedSeats((prev) => {
      const exists = prev.some((s) => s.id === seat.id);
      if (exists) {
        return prev.filter((s) => s.id !== seat.id);
      }
      if (prev.length >= maxSeats) return prev;
      return [...prev, seat];
    });
  };

  if (isLoading) {
    return <div className="h-64 animate-pulse rounded-2xl bg-white border border-slate-200" />;
  }

  if (isError || !event) {
    const msg = error instanceof ApiClientError ? error.message : 'Event not found.';
    return (
      <div className="space-y-4">
        <Link to="/" className="inline-flex items-center gap-1.5 text-sm font-medium text-indigo-600">
          <ArrowLeft className="h-4 w-4" />
          Back to events
        </Link>
        <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
          {msg}
        </div>
      </div>
    );
  }

  const isSoldOut = event.availableSeats <= 0;
  const maxSelectable = Math.max(minSeats, Math.min(maxSeats, event.availableSeats));
  const isInvalidQuantity =
    !Number.isInteger(tickets) ||
    tickets < minSeats ||
    tickets > maxSeats ||
    tickets > event.availableSeats;
  const selectedSubtotal = selectedSeats.reduce((sum, s) => sum + Number(s.price), 0);

  const holdError =
    holdMutation.error instanceof ApiClientError
      ? holdMutation.error.message
      : holdMutation.error
        ? 'Failed to hold selected seats.'
        : null;

  const bookingError =
    bookingMutation.error instanceof ApiClientError
      ? bookingMutation.error.message
      : bookingMutation.error
        ? 'Booking failed. Please try again.'
        : null;

  return (
    <div className="space-y-8">
      <Link to="/" className="inline-flex items-center gap-1.5 text-sm font-medium text-indigo-600">
        <ArrowLeft className="h-4 w-4" />
        Back to upcoming events
      </Link>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-3">
        <div className="lg:col-span-2 space-y-6">
          <div className="rounded-2xl border border-slate-200 bg-white p-8 shadow-sm space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold capitalize text-indigo-700">
                {event.category}
              </span>
              <span className="text-xs font-mono text-slate-500">{event.eventCode}</span>
            </div>

            <div>
              <h1 className="text-3xl font-bold text-slate-900">{event.name}</h1>
              <p className="mt-3 text-slate-600 leading-relaxed">{event.description}</p>
            </div>

            <div className="grid grid-cols-1 gap-4 border-t border-slate-100 pt-6 sm:grid-cols-2">
              <div className="flex items-start gap-3">
                <Calendar className="h-5 w-5 text-indigo-600 mt-0.5" />
                <div>
                  <p className="text-xs font-medium text-slate-500">Starts</p>
                  <p className="text-sm font-semibold text-slate-900">{formatDateTime(event.startsAt)}</p>
                  <p className="text-xs text-slate-500 mt-1">Ends: {formatDateTime(event.endsAt)}</p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <MapPin className="h-5 w-5 text-indigo-600 mt-0.5" />
                <div>
                  <p className="text-xs font-medium text-slate-500">Venue</p>
                  <p className="text-sm font-semibold text-slate-900">{event.venue}</p>
                </div>
              </div>
            </div>
          </div>

          <div className="space-y-3">
            <h2 className="text-xl font-bold text-slate-900">Select Your Seats (Live Seat Map)</h2>
            <SeatMap
              eventId={event.id}
              selectedSeatIds={selectedSeats.map((s) => s.id)}
              onToggleSeat={toggleSeat}
            />
          </div>
        </div>

        <aside className="space-y-6">
          {/* Seat-Based Booking Summary */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
            <h3 className="text-lg font-bold text-slate-900">Selected Seats</h3>
            {selectedSeats.length === 0 ? (
              <p className="text-sm text-slate-500">
                Click available (green) seats on the seat map to select {minSeats} to {maxSeats}{' '}
                seats.
              </p>
            ) : (
              <div className="space-y-3">
                <div className="flex flex-wrap gap-1.5">
                  {selectedSeats.map((s) => (
                    <span
                      key={s.id}
                      className="rounded-md bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700"
                    >
                      {s.seatNumber} ({s.category})
                    </span>
                  ))}
                </div>
                <div className="border-t border-slate-100 pt-3 flex items-center justify-between text-sm">
                  <span className="text-slate-600">
                    {selectedSeats.length} seat{selectedSeats.length > 1 ? 's' : ''}
                  </span>
                  <span className="text-lg font-bold text-slate-900">
                    {formatCurrency(selectedSubtotal)}
                  </span>
                </div>
                {selectedSeats.length < minSeats && (
                  <p className="text-xs text-amber-700">
                    Select at least {minSeats} seat{minSeats === 1 ? '' : 's'} to continue (
                    {minSeats - selectedSeats.length} more needed).
                  </p>
                )}
              </div>
            )}

            {holdError && (
              <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                {holdError}
              </div>
            )}

            {!isAuthenticated ? (
              <button
                type="button"
                onClick={() => navigate('/login', { state: { from: `/events/${event.id}` } })}
                className="w-full rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700"
              >
                Sign In to Continue
              </button>
            ) : (
              <button
                type="button"
                disabled={
                  selectedSeats.length < minSeats ||
                  selectedSeats.length > maxSeats ||
                  holdMutation.isPending
                }
                onClick={() => holdMutation.mutate()}
                className="w-full rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
              >
                {holdMutation.isPending ? 'Locking Seats...' : 'Continue to Booking (5-Min Hold)'}
              </button>
            )}
          </div>

          {/* Quick Quantity Booking (Backward-Compatible) */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-5">
            <div className="flex items-baseline justify-between border-b border-slate-100 pb-4">
              <div>
                <p className="text-xs text-slate-500">Quick Ticket Price</p>
                <p className="text-2xl font-bold text-slate-900">{formatCurrency(event.ticketPrice)}</p>
              </div>
              <span
                className={`rounded-full px-3 py-1 text-xs font-semibold ${
                  isSoldOut ? 'bg-rose-100 text-rose-700' : 'bg-emerald-50 text-emerald-700'
                }`}
              >
                {isSoldOut ? 'Sold Out' : `${event.availableSeats} / ${event.totalSeats} available`}
              </span>
            </div>

            {confirmedBooking ? (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-5 space-y-3">
                <div className="flex items-center gap-2 text-emerald-800 font-semibold">
                  <CheckCircle2 className="h-5 w-5" />
                  <span>Booking Confirmed!</span>
                </div>
                <div className="text-sm text-emerald-900 space-y-1">
                  <p>
                    Reference:{' '}
                    <span className="font-mono font-bold">{confirmedBooking.bookingReference}</span>
                  </p>
                  <p>Tickets: {confirmedBooking.ticketQuantity}</p>
                  <p>Total Paid: {formatCurrency(confirmedBooking.totalPrice)}</p>
                </div>
                <div className="pt-2 flex flex-col gap-2">
                  <Link
                    to="/my-bookings"
                    className="w-full text-center rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800"
                  >
                    View My Bookings
                  </Link>
                  <button
                    type="button"
                    onClick={() => setConfirmedBooking(null)}
                    className="w-full rounded-lg border border-emerald-300 px-4 py-2 text-xs font-medium text-emerald-800 hover:bg-emerald-100"
                  >
                    Book More Tickets
                  </button>
                </div>
              </div>
            ) : isSoldOut ? (
              <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
                This event is currently sold out.
              </div>
            ) : isAuthenticated ? (
              <div className="space-y-4">
                <div>
                  <label htmlFor="ticket-quantity" className="block text-sm font-medium text-slate-700">
                    Number of Tickets (Quick Book)
                  </label>
                  <input
                    id="ticket-quantity"
                    type="number"
                    min={minSeats}
                    max={maxSelectable}
                    step={1}
                    value={tickets}
                    onChange={(e) => setTickets(Number(e.target.value))}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200"
                  />
                  {isInvalidQuantity && (
                    <p className="mt-1 text-xs text-rose-600">
                      Please enter a whole number between {minSeats} and{' '}
                      {Math.min(maxSeats, event.availableSeats)}.
                    </p>
                  )}
                </div>

                <div className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2.5 text-sm">
                  <span className="text-slate-600">Estimated Total</span>
                  <span className="font-bold text-slate-900">
                    {formatCurrency(Number(event.ticketPrice) * (Number.isFinite(tickets) ? tickets : 0))}
                  </span>
                </div>

                {bookingError && (
                  <div
                    role="alert"
                    className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700"
                  >
                    {bookingError}
                  </div>
                )}

                <button
                  type="button"
                  disabled={isInvalidQuantity || bookingMutation.isPending}
                  onClick={() => bookingMutation.mutate()}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-lg border border-indigo-600 px-4 py-2.5 text-sm font-semibold text-indigo-600 hover:bg-indigo-50 disabled:opacity-60"
                >
                  <Ticket className="h-4 w-4" />
                  {bookingMutation.isPending ? 'Confirming Booking...' : 'Confirm Booking'}
                </button>
              </div>
            ) : null}
          </div>
        </aside>
      </div>
    </div>
  );
}
