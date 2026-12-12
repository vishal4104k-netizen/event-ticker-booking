import { useEffect, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Clock, CreditCard, ShieldCheck, XCircle } from 'lucide-react';
import { getBookingById } from '../api/bookings.api';
import { createPaymentOrder, verifyPayment } from '../api/payments.api';
import { releaseHeldSeats } from '../api/seats.api';
import { ApiClientError } from '../api/client';
import { useAuth } from '../features/auth/AuthContext';
import { formatCurrency, formatDateTime } from '../utils/format';

const TEST_SIGNING_SECRET =
  import.meta.env.VITE_RAZORPAY_TEST_SECRET || 'rzp_test_local_secret_change_in_prod';

async function computeTestHmac(orderId: string, paymentId: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(TEST_SIGNING_SECRET),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(`${orderId}|${paymentId}`));
  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function CheckoutPage() {
  const { bookingId } = useParams<{ bookingId: string }>();
  const { token, user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();

  const [paymentMethod, setPaymentMethod] = useState<'CARD' | 'UPI' | 'NETBANKING'>('CARD');
  const [secondsLeft, setSecondsLeft] = useState<number>(300);

  const stateHoldExpiresAt = (
    location.state as { holdResult?: { holdExpiresAt?: string } } | null
  )?.holdResult?.holdExpiresAt;

  const { data: booking, isLoading, isError, error } = useQuery({
    queryKey: ['bookings', 'detail', bookingId],
    queryFn: () => getBookingById(bookingId as string, token as string),
    enabled: Boolean(bookingId && token)
  });

  const expiresAtIso =
    booking?.seats?.[0]?.holdExpiresAt ?? stateHoldExpiresAt ?? null;

  useEffect(() => {
    if (!expiresAtIso) return;
    const updateTimer = () => {
      const diff = Math.max(0, Math.floor((new Date(expiresAtIso).getTime() - Date.now()) / 1000));
      setSecondsLeft(diff);
    };
    updateTimer();
    const timer = setInterval(updateTimer, 1000);
    return () => clearInterval(timer);
  }, [expiresAtIso]);

  const payMutation = useMutation({
    mutationFn: async (simulateFailure: boolean) => {
      const order = await createPaymentOrder(bookingId as string, token as string);
      const paymentId = `pay_${Date.now()}`;
      const signature = await computeTestHmac(order.orderId, paymentId);
      return verifyPayment(
        {
          bookingId: bookingId as string,
          orderId: order.orderId,
          paymentId,
          signature,
          simulateFailure
        },
        token as string
      );
    },
    onSuccess: (res) => {
      void queryClient.invalidateQueries({ queryKey: ['events'] });
      void queryClient.invalidateQueries({ queryKey: ['bookings'] });
      navigate(`/bookings/${res.booking.id}/confirmation`, { replace: true });
    }
  });

  const releaseMutation = useMutation({
    mutationFn: () => releaseHeldSeats(bookingId as string, token as string),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['events'] });
      navigate(booking ? `/events/${booking.eventId}` : '/', { replace: true });
    }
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

  const mins = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const secs = String(secondsLeft % 60).padStart(2, '0');
  const isExpired = secondsLeft === 0 || booking.status === 'EXPIRED';

  const subtotal = Number(booking.totalPrice);
  const convenienceFee = Number((subtotal * 0.02).toFixed(2));
  const payError =
    payMutation.error instanceof ApiClientError
      ? payMutation.error.message
      : payMutation.error
        ? 'Payment failed.'
        : null;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-slate-900">Checkout & Payment</h1>
          <p className="text-sm text-slate-600">
            Booking Ref: <span className="font-mono font-semibold">{booking.bookingReference}</span>
          </p>
        </div>

        <div
          className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-bold ${
            isExpired ? 'bg-rose-100 text-rose-700' : 'bg-amber-100 text-amber-800'
          }`}
        >
          <Clock className="h-4 w-4" />
          {isExpired ? 'Hold Expired' : `Time Remaining: ${mins}:${secs}`}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
          <h2 className="text-lg font-bold text-slate-900">Booking Summary</h2>
          <div className="space-y-1 text-sm text-slate-600">
            <p className="font-semibold text-slate-900 text-base">{booking.event.name}</p>
            <p>{formatDateTime(booking.event.startsAt)}</p>
            <p>{booking.event.venue}</p>
            <p className="pt-2">Customer: {user?.name} ({user?.email})</p>
          </div>

          {booking.seats && booking.seats.length > 0 && (
            <div className="border-t border-slate-100 pt-3">
              <p className="text-xs font-medium text-slate-500 mb-2">Selected Seats</p>
              <div className="flex flex-wrap gap-1.5">
                {booking.seats.map((s) => (
                  <span
                    key={s.id}
                    className="rounded bg-indigo-50 px-2 py-1 text-xs font-semibold text-indigo-700"
                  >
                    {s.seatNumber} ({s.category}) — {formatCurrency(s.price)}
                  </span>
                ))}
              </div>
            </div>
          )}

          <div className="border-t border-slate-100 pt-3 space-y-1.5 text-sm">
            <div className="flex justify-between text-slate-600">
              <span>Tickets ({booking.ticketQuantity})</span>
              <span>{formatCurrency(subtotal)}</span>
            </div>
            <div className="flex justify-between text-slate-500 text-xs">
              <span>Platform Fee (incl. in Test Order)</span>
              <span>{formatCurrency(convenienceFee)} (waived in test)</span>
            </div>
            <div className="flex justify-between font-bold text-slate-900 text-base pt-2 border-t border-slate-100">
              <span>Total Payable</span>
              <span>{formatCurrency(subtotal)}</span>
            </div>
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-5">
          <h2 className="text-lg font-bold text-slate-900">Payment Method (Razorpay Test Mode)</h2>

          <div className="space-y-2">
            {(['CARD', 'UPI', 'NETBANKING'] as const).map((method) => (
              <label
                key={method}
                className={`flex items-center gap-3 rounded-xl border p-3 cursor-pointer text-sm font-medium ${
                  paymentMethod === method
                    ? 'border-indigo-600 bg-indigo-50 text-indigo-900'
                    : 'border-slate-200 text-slate-700'
                }`}
              >
                <input
                  type="radio"
                  name="paymentMethod"
                  checked={paymentMethod === method}
                  onChange={() => setPaymentMethod(method)}
                />
                <CreditCard className="h-4 w-4" />
                <span>{method === 'CARD' ? 'Credit / Debit Card' : method === 'UPI' ? 'UPI' : 'Net Banking'}</span>
              </label>
            ))}
          </div>

          {payError && (
            <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
              {payError}
            </div>
          )}

          <div className="space-y-2.5 pt-2">
            <button
              type="button"
              disabled={isExpired || payMutation.isPending}
              onClick={() => payMutation.mutate(false)}
              className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
            >
              <ShieldCheck className="h-4 w-4" />
              {payMutation.isPending ? 'Verifying Payment...' : `Pay ${formatCurrency(subtotal)} & Confirm`}
            </button>

            <button
              type="button"
              disabled={isExpired || payMutation.isPending}
              onClick={() => payMutation.mutate(true)}
              className="w-full rounded-lg border border-amber-300 bg-amber-50 px-4 py-2 text-xs font-semibold text-amber-800 hover:bg-amber-100 disabled:opacity-50"
            >
              Simulate Payment Failure (Test Release)
            </button>

            <button
              type="button"
              disabled={releaseMutation.isPending}
              onClick={() => releaseMutation.mutate()}
              className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <XCircle className="h-4 w-4" />
              Cancel Checkout & Release Seats
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
