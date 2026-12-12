import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { QRCodeSVG } from 'qrcode.react';
import { CheckCircle2, Printer } from 'lucide-react';
import { getBookingById } from '../api/bookings.api';
import { ApiClientError } from '../api/client';
import { useAuth } from '../features/auth/AuthContext';
import { formatCurrency, formatDateTime } from '../utils/format';

export function BookingConfirmationPage() {
  const { bookingId } = useParams<{ bookingId: string }>();
  const { token } = useAuth();

  const { data: booking, isLoading, isError, error } = useQuery({
    queryKey: ['bookings', 'detail', bookingId],
    queryFn: () => getBookingById(bookingId as string, token as string),
    enabled: Boolean(bookingId && token)
  });

  if (isLoading) {
    return <div className="h-64 animate-pulse rounded-2xl border border-slate-200 bg-white" />;
  }

  if (isError || !booking) {
    return (
      <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
        {error instanceof ApiClientError ? error.message : 'Booking not found.'}
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 print:hidden">
        <div className="flex items-center gap-2 text-emerald-700">
          <CheckCircle2 className="h-7 w-7" />
          <div>
            <h1 className="text-2xl font-bold text-slate-900">Booking Confirmed!</h1>
            <p className="text-sm text-slate-600">
              Reference: <span className="font-mono font-bold">{booking.bookingReference}</span>
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
        >
          <Printer className="h-4 w-4" />
          Print / Save PDF Ticket
        </button>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-2">
        <h2 className="text-xl font-bold text-slate-900">{booking.event.name}</h2>
        <p className="text-sm text-slate-600">
          {formatDateTime(booking.event.startsAt)} • {booking.event.venue}
        </p>
        <p className="text-sm text-slate-700">
          Status: <span className="font-semibold text-emerald-700">{booking.status}</span> • Total
          Paid: <span className="font-bold">{formatCurrency(booking.totalPrice)}</span>
        </p>
      </div>

      <div className="space-y-4">
        <h3 className="text-lg font-bold text-slate-900">Your E-Tickets</h3>
        {booking.tickets && booking.tickets.length > 0 ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {booking.tickets.map((ticket) => (
              <div
                key={ticket.id}
                className="flex items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
              >
                <div className="space-y-1">
                  <p className="font-mono text-xs font-bold text-indigo-700">{ticket.ticketCode}</p>
                  <p className="text-lg font-bold text-slate-900">
                    Seat {ticket.seatNumber ?? 'General'}
                  </p>
                  <p className="text-xs font-medium uppercase text-slate-500">
                    {ticket.category ?? 'STANDARD'}
                  </p>
                  <p className="text-xs text-slate-500">{booking.event.name}</p>
                </div>
                <QRCodeSVG value={ticket.qrPayload} size={88} />
              </div>
            ))}
          </div>
        ) : (
          <div className="rounded-2xl border border-slate-200 bg-white p-5 flex items-center justify-between">
            <div>
              <p className="font-mono text-sm font-bold text-indigo-700">
                {booking.bookingReference}
              </p>
              <p className="text-sm text-slate-700">
                {booking.ticketQuantity} General Admission Ticket(s)
              </p>
            </div>
            <QRCodeSVG
              value={JSON.stringify({
                bookingReference: booking.bookingReference,
                eventId: booking.eventId,
                tickets: booking.ticketQuantity
              })}
              size={88}
            />
          </div>
        )}
      </div>

      <div className="print:hidden">
        <Link to="/my-bookings" className="text-sm font-semibold text-indigo-600 hover:text-indigo-700">
          ← Go to My Bookings
        </Link>
      </div>
    </div>
  );
}
