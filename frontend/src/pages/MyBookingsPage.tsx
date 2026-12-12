import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Calendar, MapPin, XCircle } from 'lucide-react';
import { cancelBooking, getMyBookings } from '../api/bookings.api';
import { ApiClientError } from '../api/client';
import { useAuth } from '../features/auth/AuthContext';
import { formatCurrency, formatDateTime } from '../utils/format';

export function MyBookingsPage() {
  const { token } = useAuth();
  const queryClient = useQueryClient();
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

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold text-slate-900">My Bookings</h1>
        <p className="mt-1 text-sm text-slate-600">
          View your ticket reservations and cancel before an event begins.
        </p>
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

      {!bookings || bookings.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center space-y-3">
          <p className="text-base font-semibold text-slate-800">You have no bookings yet</p>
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
          {bookings.map((booking) => {
            const isCancelled = booking.status === 'CANCELLED';
            const eventStarted = new Date(booking.event.startsAt) <= new Date();
            const canCancel = !isCancelled && !eventStarted;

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
                        isCancelled
                          ? 'bg-slate-100 text-slate-600'
                          : 'bg-emerald-50 text-emerald-700'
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
                </div>

                <div className="flex flex-col items-start gap-3 sm:items-end">
                  <div className="text-left sm:text-right">
                    <p className="text-xs text-slate-500">
                      {booking.ticketQuantity} ticket{booking.ticketQuantity > 1 ? 's' : ''} ×{' '}
                      {formatCurrency(booking.unitPriceAtBooking)}
                    </p>
                    <p className="text-lg font-bold text-slate-900">
                      {formatCurrency(booking.totalPrice)}
                    </p>
                  </div>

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
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
