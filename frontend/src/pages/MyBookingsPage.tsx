import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Calendar, CreditCard, MapPin, Ticket, XCircle } from 'lucide-react';
import { cancelBooking, getMyBookings } from '../api/bookings.api';
import { ApiClientError } from '../api/client';
import { useAuth } from '../features/auth/AuthContext';
import { formatCurrency, formatDateTime } from '../utils/format';

type BookingTab = 'ALL' | 'UPCOMING' | 'COMPLETED' | 'CANCELLED';

export function MyBookingsPage() {
  const { token } = useAuth();
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<BookingTab>('ALL');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  const { data: bookings, isLoading, isError, error } = useQuery({
    queryKey: ['bookings', 'me'],
    queryFn: () => getMyBookings(token as string),
    enabled: Boolean(token)
  });

  const cancelMutation = useMutation({
    mutationFn: (bookingId: string) => cancelBooking(bookingId, token as string),
    onSuccess: (cancelled) => {
      setFeedback({
        type: 'success',
        text: `Booking ${cancelled.bookingReference} cancelled and seats restored.`
      });
      void queryClient.invalidateQueries({ queryKey: ['bookings', 'me'] });
      void queryClient.invalidateQueries({ queryKey: ['events'] });
    },
    onError: (err) => {
      const msg =
        err instanceof ApiClientError ? err.message : 'Unable to cancel booking at this time.';
      setFeedback({ type: 'error', text: msg });
    }
  });

  if (isLoading) {
    return <div className="h-48 animate-pulse rounded-2xl border border-slate-200 bg-white" />;
  }

  if (isError) {
    const msg = error instanceof ApiClientError ? error.message : 'Failed to load bookings.';
    return (
      <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
        {msg}
      </div>
    );
  }

  const now = new Date();
  const filteredBookings = (bookings ?? []).filter((b) => {
    const eventStarts = new Date(b.event.startsAt);
    if (activeTab === 'UPCOMING') {
      return (b.status === 'CONFIRMED' || b.status === 'PENDING') && eventStarts > now;
    }
    if (activeTab === 'COMPLETED') {
      return b.status === 'CONFIRMED' && eventStarts <= now;
    }
    if (activeTab === 'CANCELLED') {
      return b.status === 'CANCELLED' || b.status === 'EXPIRED' || b.status === 'PAYMENT_FAILED';
    }
    return true;
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold text-slate-900">My Bookings</h1>
        <p className="mt-1 text-sm text-slate-600">
          View your ticket reservations, download QR e-tickets, or cancel before an event begins.
        </p>
      </div>

      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        {(['ALL', 'UPCOMING', 'COMPLETED', 'CANCELLED'] as const).map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => setActiveTab(tab)}
            className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors ${
              activeTab === tab
                ? 'bg-indigo-600 text-white'
                : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
            }`}
          >
            {tab}
          </button>
        ))}
      </div>

      {feedback && (
        <div
          role="alert"
          className={`rounded-xl border px-4 py-3 text-sm ${
            feedback.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-rose-200 bg-rose-50 text-rose-700'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {filteredBookings.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center space-y-3">
          <p className="text-base font-semibold text-slate-800">No bookings in this category</p>
          <p className="text-sm text-slate-500">Browse upcoming events to reserve your seats.</p>
          <Link
            to="/"
            className="inline-block rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
          >
            Explore Events
          </Link>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredBookings.map((booking) => {
            const isConfirmed = booking.status === 'CONFIRMED';
            const isPending = booking.status === 'PENDING';
            const eventStarted = new Date(booking.event.startsAt) <= now;
            const canCancel = isConfirmed && !eventStarted;

            return (
              <article
                key={booking.id}
                className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:flex-row sm:items-center"
              >
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="font-mono text-xs font-bold text-indigo-700 bg-indigo-50 px-2.5 py-1 rounded-md">
                      {booking.bookingReference}
                    </span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                        isConfirmed
                          ? 'bg-emerald-50 text-emerald-700'
                          : isPending
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {booking.status}
                    </span>
                  </div>

                  <h2 className="text-lg font-bold text-slate-900">
                    <Link to={`/events/${booking.eventId}`} className="hover:text-indigo-600">
                      {booking.event.name}
                    </Link>
                  </h2>

                  <div className="flex flex-wrap gap-4 text-sm text-slate-600">
                    <span className="inline-flex items-center gap-1.5">
                      <Calendar className="h-4 w-4 text-slate-400" />
                      {formatDateTime(booking.event.startsAt)}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <MapPin className="h-4 w-4 text-slate-400" />
                      {booking.event.venue}
                    </span>
                  </div>

                  {booking.seats && booking.seats.length > 0 && (
                    <p className="text-xs text-slate-500">
                      Seats: {booking.seats.map((s) => s.seatNumber).join(', ')}
                    </p>
                  )}
                </div>

                <div className="flex flex-col items-start gap-3 sm:items-end">
                  <div className="text-left sm:text-right">
                    <p className="text-xs text-slate-500">
                      {booking.ticketQuantity} ticket{booking.ticketQuantity > 1 ? 's' : ''}
                    </p>
                    <p className="text-lg font-bold text-slate-900">
                      {formatCurrency(booking.totalPrice)}
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {isPending && (
                      <Link
                        to={`/checkout/${booking.id}`}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-700"
                      >
                        <CreditCard className="h-4 w-4" />
                        Complete Payment
                      </Link>
                    )}

                    {isConfirmed && (
                      <Link
                        to={`/bookings/${booking.id}/confirmation`}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
                      >
                        <Ticket className="h-4 w-4" />
                        View / Download Ticket
                      </Link>
                    )}

                    {canCancel && (
                      <button
                        type="button"
                        disabled={cancelMutation.isPending}
                        onClick={() => cancelMutation.mutate(booking.id)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-60"
                      >
                        <XCircle className="h-4 w-4" />
                        Cancel Booking
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
