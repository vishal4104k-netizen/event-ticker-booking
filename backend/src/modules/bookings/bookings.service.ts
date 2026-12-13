import crypto from 'crypto';
import { Booking, BookingStatus, Event, Prisma } from '@prisma/client';
import { prisma } from '../../config/database';
import { AppError } from '../../shared/errors/AppError';
import { cacheService } from '../../shared/cache/cacheService';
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

export async function validateUserSeatPurchaseLimits(
  tx: Prisma.TransactionClient,
  params: {
    userId: string;
    eventId: string;
    requestedSeats: number;
    minSeatsPerBooking: number;
    maxSeatsPerUser: number;
  }
): Promise<void> {
  const { userId, eventId, requestedSeats, minSeatsPerBooking, maxSeatsPerUser } = params;

  if (requestedSeats < minSeatsPerBooking) {
    throw new AppError(
      `Minimum ${minSeatsPerBooking} seat${minSeatsPerBooking === 1 ? '' : 's'} must be purchased for this event`,
      400,
      'MIN_SEATS_NOT_MET'
    );
  }

  // Serialize concurrent bookings/holds for the same user to prevent race conditions on per-user limits.
  await tx.$queryRaw`SELECT id FROM users WHERE id = ${userId}::uuid FOR UPDATE`;

  const existingAggregate = await tx.booking.aggregate({
    where: {
      userId,
      eventId,
      status: { in: ['CONFIRMED', 'PENDING'] }
    },
    _sum: { ticketQuantity: true }
  });

  const alreadyPurchasedOrHeld = existingAggregate._sum.ticketQuantity ?? 0;
  if (alreadyPurchasedOrHeld + requestedSeats > maxSeatsPerUser) {
    const remaining = Math.max(0, maxSeatsPerUser - alreadyPurchasedOrHeld);
    throw new AppError(
      `Seat limit exceeded: maximum ${maxSeatsPerUser} seat${maxSeatsPerUser === 1 ? '' : 's'} allowed per user for this event (${remaining} remaining)`,
      409,
      'MAX_SEATS_PER_USER_EXCEEDED'
    );
  }
}

const BOOKING_OPERATION = 'CREATE_BOOKING';

function hashBookingRequest(eventId: string, tickets: number): string {
  return crypto.createHash('sha256').update(JSON.stringify({ eventId, tickets })).digest('hex');
}

function isUniqueConstraintError(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { code?: string }).code === 'P2002'
  );
}

export class BookingsService {
  async bookTickets(
    userId: string,
    eventId: string,
    tickets: number,
    idempotencyKey?: string
  ): Promise<BookingDto> {
    const now = new Date();
    const requestHash = idempotencyKey ? hashBookingRequest(eventId, tickets) : undefined;

    try {
      const bookingDto = await prisma.$transaction(async (tx) => {
        if (idempotencyKey && requestHash) {
          const existingKey = await tx.idempotencyKey.findUnique({
            where: {
              userId_operation_idempotencyKey: {
                userId,
                operation: BOOKING_OPERATION,
                idempotencyKey
              }
            }
          });

          if (existingKey) {
            if (existingKey.requestHash !== requestHash) {
              throw new AppError(
                'Idempotency-Key was already used with a different request',
                409,
                'IDEMPOTENCY_KEY_CONFLICT'
              );
            }
            return existingKey.responseBody as unknown as BookingDto;
          }
        }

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

        await validateUserSeatPurchaseLimits(tx, {
          userId,
          eventId,
          requestedSeats: tickets,
          minSeatsPerBooking: event.minSeatsPerBooking,
          maxSeatsPerUser: event.maxSeatsPerUser
        });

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
          throw new AppError('Insufficient tickets available', 409, 'INSUFFICIENT_INVENTORY');
        }

        const unitPrice = event.ticketPrice;
        const totalPrice = calculateBookingTotal(unitPrice, tickets);

        const booking = await tx.booking.create({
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

        const bookingDto = toBookingDto(booking);

        if (idempotencyKey && requestHash) {
          await tx.idempotencyKey.create({
            data: {
              userId,
              operation: BOOKING_OPERATION,
              idempotencyKey,
              requestHash,
              status: 'COMPLETED',
              responseStatus: 201,
              responseBody: JSON.parse(JSON.stringify(bookingDto)) as Prisma.InputJsonValue
            }
          });
        }

        return bookingDto;
      });

      await cacheService.invalidateEventCaches(eventId);
      return bookingDto;
    } catch (error) {
      if (idempotencyKey && requestHash && isUniqueConstraintError(error)) {
        const existingKey = await prisma.idempotencyKey.findUnique({
          where: {
            userId_operation_idempotencyKey: {
              userId,
              operation: BOOKING_OPERATION,
              idempotencyKey
            }
          }
        });

        if (existingKey) {
          if (existingKey.requestHash !== requestHash) {
            throw new AppError(
              'Idempotency-Key was already used with a different request',
              409,
              'IDEMPOTENCY_KEY_CONFLICT'
            );
          }
          return existingKey.responseBody as unknown as BookingDto;
        }
      }
      throw error;
    }
  }

  async listUserBookings(userId: string): Promise<BookingWithEventDto[]> {
    const bookings = await prisma.booking.findMany({
      where: { userId },
      include: { event: true, seats: true, tickets: true, payments: true },
      orderBy: { createdAt: 'desc' }
    });

    return bookings.map((b) => ({
      ...toBookingWithEventDto(b),
      seats: b.seats,
      tickets: b.tickets,
      payments: b.payments
    }));
  }

  async getBookingById(userId: string, role: string, bookingId: string) {
    const booking = await prisma.booking.findUnique({
      where: { id: bookingId },
      include: { event: true, seats: true, tickets: true, payments: true }
    });
    if (!booking) {
      throw new AppError('Booking not found', 404, 'BOOKING_NOT_FOUND');
    }
    if (booking.userId !== userId && role !== 'ADMIN' && role !== 'SUPER_ADMIN') {
      throw new AppError('You are not authorized to view this booking', 403, 'FORBIDDEN');
    }

    return {
      ...toBookingWithEventDto(booking),
      seats: booking.seats,
      tickets: booking.tickets,
      payments: booking.payments
    };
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

      await tx.seat.updateMany({
        where: { bookingId: booking.id, status: 'BOOKED' },
        data: {
          status: 'AVAILABLE',
          heldBy: null,
          holdToken: null,
          holdExpiresAt: null,
          bookingId: null
        }
      });

      await tx.event.update({
        where: { id: booking.eventId },
        data: {
          availableSeats: { increment: booking.ticketQuantity }
        }
      });

      return booking;
    });

    await cacheService.invalidateEventCaches(cancelled.eventId);
    return toBookingDto(cancelled);
  }
}
