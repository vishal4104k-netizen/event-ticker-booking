import crypto from 'crypto';
import { Booking, BookingStatus, Prisma } from '@prisma/client';
import { prisma } from '../../config/database';
import { AppError } from '../../shared/errors/AppError';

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
}
