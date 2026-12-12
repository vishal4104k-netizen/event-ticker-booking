import crypto from 'crypto';
import { Payment, PaymentStatus, Ticket } from '@prisma/client';
import { prisma } from '../../config/database';
import { env } from '../../config/environment';
import { AppError } from '../../shared/errors/AppError';
import { cacheService } from '../../shared/cache/cacheService';
import { emitSeatUpdate } from '../../sockets/seatSocket';
import { BookingDto, toBookingDto } from '../bookings/bookings.service';
import { VerifyPaymentInput } from './payments.validation';

export interface PaymentDto {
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
  createdAt: Date;
  updatedAt: Date;
}

export interface TicketDto {
  id: string;
  ticketCode: string;
  bookingId: string;
  eventId: string;
  seatId: string | null;
  userId: string;
  seatNumber: string | null;
  category: string | null;
  qrPayload: string;
  issuedAt: Date;
}

export function toPaymentDto(payment: Payment): PaymentDto {
  return {
    id: payment.id,
    bookingId: payment.bookingId,
    userId: payment.userId,
    provider: payment.provider,
    providerOrderId: payment.providerOrderId,
    providerPaymentId: payment.providerPaymentId,
    amount: payment.amount.toFixed(2),
    currency: payment.currency,
    status: payment.status,
    failureReason: payment.failureReason,
    createdAt: payment.createdAt,
    updatedAt: payment.updatedAt
  };
}

export function toTicketDto(ticket: Ticket): TicketDto {
  return {
    id: ticket.id,
    ticketCode: ticket.ticketCode,
    bookingId: ticket.bookingId,
    eventId: ticket.eventId,
    seatId: ticket.seatId,
    userId: ticket.userId,
    seatNumber: ticket.seatNumber,
    category: ticket.category,
    qrPayload: ticket.qrPayload,
    issuedAt: ticket.issuedAt
  };
}

function verifyHmacSignature(orderId: string, paymentId: string, signature: string): boolean {
  const expected = crypto
    .createHmac('sha256', env.RAZORPAY_KEY_SECRET)
    .update(`${orderId}|${paymentId}`)
    .digest('hex');

  const expectedBuf = Buffer.from(expected, 'utf8');
  const providedBuf = Buffer.from(signature, 'utf8');
  if (expectedBuf.length !== providedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(expectedBuf, providedBuf);
}

async function releaseHeldSeatsAndFailBooking(
  bookingId: string,
  paymentId: string,
  bookingStatus: 'PAYMENT_FAILED' | 'EXPIRED',
  paymentStatus: 'FAILED' | 'REFUNDED',
  reason: string
): Promise<void> {
  await prisma.$transaction(async (tx) => {
    await tx.seat.updateMany({
      where: { bookingId, status: 'HELD' },
      data: {
        status: 'AVAILABLE',
        heldBy: null,
        holdToken: null,
        holdExpiresAt: null,
        bookingId: null
      }
    });

    await tx.booking.updateMany({
      where: { id: bookingId, status: 'PENDING' },
      data: { status: bookingStatus }
    });

    await tx.payment.update({
      where: { id: paymentId },
      data: { status: paymentStatus, failureReason: reason }
    });
  });
}

export class PaymentsService {
  async createOrder(userId: string, bookingId: string) {
    const now = new Date();
    const booking = await prisma.booking.findUnique({
      where: { id: bookingId },
      include: { seats: true }
    });

    if (!booking) {
      throw new AppError('Booking not found', 404, 'BOOKING_NOT_FOUND');
    }
    if (booking.userId !== userId) {
      throw new AppError('You are not authorized to pay for this booking', 403, 'FORBIDDEN');
    }
    if (booking.status !== 'PENDING') {
      throw new AppError('Booking is not awaiting payment', 409, 'BOOKING_NOT_PENDING');
    }

    const hasExpiredSeat = booking.seats.some(
      (s) => s.status !== 'HELD' || !s.holdExpiresAt || s.holdExpiresAt <= now
    );
    if (booking.seats.length === 0 || hasExpiredSeat) {
      throw new AppError('Seat hold has expired. Please select seats again.', 409, 'HOLD_EXPIRED');
    }

    const orderId = `order_${crypto.randomBytes(8).toString('hex')}`;
    const payment = await prisma.payment.create({
      data: {
        bookingId: booking.id,
        userId,
        provider: 'RAZORPAY_TEST',
        providerOrderId: orderId,
        amount: booking.totalPrice,
        currency: 'INR',
        status: 'CREATED'
      }
    });

    return {
      payment: toPaymentDto(payment),
      orderId,
      amount: booking.totalPrice.toFixed(2),
      currency: 'INR',
      keyId: env.RAZORPAY_KEY_ID
    };
  }

  async verifyPayment(
    userId: string,
    input: VerifyPaymentInput
  ): Promise<{ booking: BookingDto; payment: PaymentDto; tickets: TicketDto[] }> {
    const payment = await prisma.payment.findUnique({
      where: { providerOrderId: input.orderId }
    });

    if (!payment || payment.bookingId !== input.bookingId) {
      throw new AppError('Payment order not found', 404, 'PAYMENT_NOT_FOUND');
    }
    if (payment.userId !== userId) {
      throw new AppError('You are not authorized to verify this payment', 403, 'FORBIDDEN');
    }

    // Idempotent replay when already verified
    if (payment.status === 'SUCCESS') {
      const existingBooking = await prisma.booking.findUnique({ where: { id: input.bookingId } });
      const existingTickets = await prisma.ticket.findMany({
        where: { bookingId: input.bookingId }
      });
      if (existingBooking && existingBooking.status === 'CONFIRMED') {
        return {
          booking: toBookingDto(existingBooking),
          payment: toPaymentDto(payment),
          tickets: existingTickets.map(toTicketDto)
        };
      }
    }

    // Verify signature outside DB transaction
    const signatureValid = verifyHmacSignature(input.orderId, input.paymentId, input.signature);
    if (!signatureValid) {
      await releaseHeldSeatsAndFailBooking(
        input.bookingId,
        payment.id,
        'PAYMENT_FAILED',
        'FAILED',
        'Invalid payment signature'
      );
      throw new AppError('Invalid payment signature', 400, 'PAYMENT_SIGNATURE_INVALID');
    }

    if (input.simulateFailure) {
      await releaseHeldSeatsAndFailBooking(
        input.bookingId,
        payment.id,
        'PAYMENT_FAILED',
        'FAILED',
        'Payment failed at gateway'
      );
      throw new AppError('Payment failed. Held seats have been released.', 402, 'PAYMENT_FAILED');
    }

    const now = new Date();

    const result = await prisma.$transaction(async (tx) => {
      const booking = await tx.booking.findUnique({
        where: { id: input.bookingId },
        include: { seats: true }
      });

      if (!booking) {
        throw new AppError('Booking not found', 404, 'BOOKING_NOT_FOUND');
      }

      const holdValid =
        booking.status === 'PENDING' &&
        booking.seats.length > 0 &&
        booking.seats.every(
          (s) =>
            s.status === 'HELD' && s.heldBy === userId && s.holdExpiresAt && s.holdExpiresAt > now
        );

      if (!holdValid) {
        return { expired: true as const, booking };
      }

      await tx.seat.updateMany({
        where: { bookingId: booking.id, status: 'HELD', heldBy: userId },
        data: {
          status: 'BOOKED',
          heldBy: null,
          holdToken: null,
          holdExpiresAt: null
        }
      });

      await tx.event.updateMany({
        where: { id: booking.eventId, availableSeats: { gte: booking.ticketQuantity } },
        data: { availableSeats: { decrement: booking.ticketQuantity } }
      });

      const confirmedBooking = await tx.booking.update({
        where: { id: booking.id },
        data: { status: 'CONFIRMED' }
      });

      const updatedPayment = await tx.payment.update({
        where: { id: payment.id },
        data: {
          status: 'SUCCESS',
          providerPaymentId: input.paymentId
        }
      });

      const ticketsToCreate = booking.seats.map((seat) => {
        const ticketCode = `TKT-${crypto.randomBytes(5).toString('hex').toUpperCase()}`;
        return {
          ticketCode,
          bookingId: booking.id,
          eventId: booking.eventId,
          seatId: seat.id,
          userId,
          seatNumber: seat.seatNumber,
          category: seat.category,
          qrPayload: JSON.stringify({
            ticketCode,
            bookingReference: booking.bookingReference,
            eventId: booking.eventId,
            seatNumber: seat.seatNumber,
            category: seat.category
          })
        };
      });

      await tx.ticket.createMany({ data: ticketsToCreate });
      const tickets = await tx.ticket.findMany({ where: { bookingId: booking.id } });

      return {
        expired: false as const,
        booking: confirmedBooking,
        payment: updatedPayment,
        tickets
      };
    });

    if (result.expired) {
      await releaseHeldSeatsAndFailBooking(
        input.bookingId,
        payment.id,
        'EXPIRED',
        'REFUNDED',
        'Hold expired before payment confirmation; automatic refund initiated'
      );
      throw new AppError(
        'Seat hold expired before confirmation. Payment has been marked for refund.',
        409,
        'HOLD_EXPIRED_REFUNDED'
      );
    }

    await cacheService.invalidateEventCaches(result.booking.eventId);
    emitSeatUpdate(result.booking.eventId, {
      action: 'seat:booked',
      bookingId: result.booking.id
    });

    return {
      booking: toBookingDto(result.booking),
      payment: toPaymentDto(result.payment),
      tickets: result.tickets.map(toTicketDto)
    };
  }
}
