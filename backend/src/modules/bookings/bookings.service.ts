import crypto from 'crypto';
import { Booking, BookingStatus, Event, Prisma } from '@prisma/client';
import { prisma } from '../../config/database';
import { AppError } from '../../shared/errors/AppError';
import { EventDto, toEventDto } from '../events/events.service';

export interface BookingDto {
  id: string;
  bookingReference: string;
  userId: string;
  eventId: string;
  ticketQuantity: number;
  unitPriceAtBooking: string;
  totalPrice: string;
  status: BookingStatus;
  createdAt: Date;
  updatedAt: Date;
}

export interface BookingWithEventDto extends BookingDto {
  event: EventDto;
}

export function calculateBookingTotal(unitPrice: Prisma.Decimal, quantity: number): Prisma.Decimal {
  return unitPrice.mul(quantity);
}

export function generateBookingReference(): string {
  return `BK-${crypto.randomBytes(5).toString('hex').toUpperCase()}`;
}

export function toBookingDto(booking: Booking): BookingDto {
  return {
    id: booking.id,
    bookingReference: booking.bookingReference,
    userId: booking.userId,
    eventId: booking.eventId,
    ticketQuantity: booking.ticketQuantity,
    unitPriceAtBooking: booking.unitPriceAtBooking.toFixed(2),
    totalPrice: booking.totalPrice.toFixed(2),
    status: booking.status,
    createdAt: booking.createdAt,
    updatedAt: booking.updatedAt
  };
}

export function toBookingWithEventDto(booking: Booking & { event: Event }): BookingWithEventDto {
  return {
    ...toBookingDto(booking),
    event: toEventDto(booking.event)
  };
}

export class BookingsService {
  async bookTickets(userId: string, eventId: string, tickets: number): Promise<BookingDto> {
    const now = new Date();

    const booking = await prisma.$transaction(async (tx) => {
      const updated = await tx.event.updateMany({
        where: {
          id: eventId,
          status: 'ACTIVE',
          startsAt: { gt: now },
          availableSeats: { gte: tickets }
        },
        data: {
          availableSeats: { decrement: tickets }
        }
      });

      if (updated.count === 0) {
        const event = await tx.event.findUnique({ where: { id: eventId } });
        if (!event || event.status === 'DELETED') {
          throw new AppError('Event not found', 404, 'EVENT_NOT_FOUND');
        }
        if (event.status !== 'ACTIVE' || event.startsAt <= now) {
          throw new AppError(
            'Past or inactive events cannot be booked',
            409,
            'PAST_EVENT_BOOKING_NOT_ALLOWED'
          );
        }
        throw new AppError('Insufficient tickets available', 409, 'INSUFFICIENT_INVENTORY');
      }

      const event = await tx.event.findUnique({ where: { id: eventId } });
      if (!event) {
        throw new AppError('Event not found', 404, 'EVENT_NOT_FOUND');
      }

      const unitPrice = event.ticketPrice;
      const totalPrice = calculateBookingTotal(unitPrice, tickets);

      return tx.booking.create({
        data: {
          bookingReference: generateBookingReference(),
          userId,
          eventId,
          ticketQuantity: tickets,
          unitPriceAtBooking: unitPrice,
          totalPrice,
          status: 'CONFIRMED'
        }
      });
    });

    return toBookingDto(booking);
  }

  async listUserBookings(userId: string): Promise<BookingWithEventDto[]> {
    const bookings = await prisma.booking.findMany({
      where: { userId },
      include: { event: true },
      orderBy: { createdAt: 'desc' }
    });

    return bookings.map(toBookingWithEventDto);
  }

  async cancelBooking(userId: string, bookingId: string): Promise<BookingDto> {
    const now = new Date();

    const cancelled = await prisma.$transaction(async (tx) => {
      const updated = await tx.booking.updateMany({
        where: {
          id: bookingId,
          userId,
          status: 'CONFIRMED'
        },
        data: {
          status: 'CANCELLED'
        }
      });

      if (updated.count === 0) {
        const existing = await tx.booking.findUnique({ where: { id: bookingId } });
        if (!existing) {
          throw new AppError('Booking not found', 404, 'BOOKING_NOT_FOUND');
        }
        if (existing.userId !== userId) {
          throw new AppError('You are not authorized to cancel this booking', 403, 'FORBIDDEN');
        }
        throw new AppError('Booking is already cancelled', 409, 'BOOKING_ALREADY_CANCELLED');
      }

      const booking = await tx.booking.findUnique({
        where: { id: bookingId },
        include: { event: true }
      });

      if (!booking) {
        throw new AppError('Booking not found', 404, 'BOOKING_NOT_FOUND');
      }

      if (booking.event.startsAt <= now) {
        throw new AppError(
          'Cannot cancel booking after the event has started',
          409,
          'EVENT_ALREADY_STARTED'
        );
      }

      await tx.event.update({
        where: { id: booking.eventId },
        data: {
          availableSeats: { increment: booking.ticketQuantity }
        }
      });

      return booking;
    });

    return toBookingDto(cancelled);
  }
}
