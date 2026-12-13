import crypto from 'crypto';
import { Prisma, Seat, SeatCategory, SeatStatus } from '@prisma/client';
import { prisma } from '../../config/database';
import { AppError } from '../../shared/errors/AppError';
import { emitSeatUpdate } from '../../sockets/seatSocket';
import {
  BookingDto,
  generateBookingReference,
  toBookingDto,
  validateUserSeatPurchaseLimits
} from '../bookings/bookings.service';
import { ConfigureSeatsInput } from './seats.validation';

export const HOLD_DURATION_MS = 5 * 60 * 1000;

export interface SeatDto {
  id: string;
  eventId: string;
  rowLabel: string;
  seatNumber: string;
  category: SeatCategory;
  price: string;
  status: SeatStatus;
  heldBy: string | null;
  holdExpiresAt: Date | null;
  bookingId: string | null;
}

export interface HoldSeatsResult {
  booking: BookingDto;
  seats: SeatDto[];
  holdToken: string;
  holdExpiresAt: Date;
}

export function toSeatDto(seat: Seat): SeatDto {
  return {
    id: seat.id,
    eventId: seat.eventId,
    rowLabel: seat.rowLabel,
    seatNumber: seat.seatNumber,
    category: seat.category,
    price: seat.price.toFixed(2),
    status: seat.status,
    heldBy: seat.heldBy,
    holdExpiresAt: seat.holdExpiresAt,
    bookingId: seat.bookingId
  };
}

export async function releaseExpiredSeatHolds(eventId?: string): Promise<number> {
  const now = new Date();

  return prisma.$transaction(async (tx) => {
    const expiredSeats = await tx.seat.findMany({
      where: {
        ...(eventId ? { eventId } : {}),
        status: 'HELD',
        holdExpiresAt: { lte: now }
      },
      select: { id: true, bookingId: true }
    });

    if (expiredSeats.length === 0) {
      return 0;
    }

    const seatIds = expiredSeats.map((s) => s.id);
    const bookingIds = Array.from(
      new Set(expiredSeats.map((s) => s.bookingId).filter((id): id is string => Boolean(id)))
    );

    const released = await tx.seat.updateMany({
      where: {
        id: { in: seatIds },
        status: 'HELD',
        holdExpiresAt: { lte: now }
      },
      data: {
        status: 'AVAILABLE',
        heldBy: null,
        holdToken: null,
        holdExpiresAt: null,
        bookingId: null
      }
    });

    if (bookingIds.length > 0) {
      await tx.booking.updateMany({
        where: {
          id: { in: bookingIds },
          status: 'PENDING'
        },
        data: { status: 'EXPIRED' }
      });
    }

    return released.count;
  });
}

function buildDefaultSeatLayout(
  eventId: string,
  totalSeats: number,
  basePrice: Prisma.Decimal
): Prisma.SeatCreateManyInput[] {
  const count = Math.min(totalSeats, 200);
  const seatsPerRow = 10;
  const totalRows = Math.ceil(count / seatsPerRow);
  const vipRows = totalRows >= 3 ? Math.max(1, Math.floor(totalRows * 0.2)) : 1;
  const premiumRows = totalRows >= 3 ? Math.max(1, Math.floor(totalRows * 0.3)) : 0;
  const seats: Prisma.SeatCreateManyInput[] = [];

  for (let i = 0; i < count; i++) {
    const rowIndex = Math.floor(i / seatsPerRow);
    const seatInRow = (i % seatsPerRow) + 1;
    const rowLabel =
      String.fromCharCode(65 + (rowIndex % 26)) +
      (rowIndex >= 26 ? String(Math.floor(rowIndex / 26)) : '');
    const seatNumber = `${rowLabel}${seatInRow}`;

    let category: SeatCategory = 'STANDARD';
    let price = basePrice;
    if (rowIndex < vipRows) {
      category = 'VIP';
      price = basePrice.mul('1.5').toDecimalPlaces(2);
    } else if (rowIndex < vipRows + premiumRows) {
      category = 'PREMIUM';
      price = basePrice.mul('1.25').toDecimalPlaces(2);
    }

    seats.push({
      eventId,
      rowLabel,
      seatNumber,
      category,
      price,
      status: 'AVAILABLE'
    });
  }

  return seats;
}

export class SeatsService {
  async getEventSeats(eventId: string): Promise<SeatDto[]> {
    const event = await prisma.event.findUnique({ where: { id: eventId } });
    if (!event || event.status === 'DELETED') {
      throw new AppError('Event not found', 404, 'EVENT_NOT_FOUND');
    }

    await releaseExpiredSeatHolds(eventId);

    let seats = await prisma.seat.findMany({
      where: { eventId },
      orderBy: [{ rowLabel: 'asc' }, { seatNumber: 'asc' }]
    });

    if (seats.length === 0 && event.totalSeats > 0) {
      const generated = buildDefaultSeatLayout(eventId, event.totalSeats, event.ticketPrice);
      await prisma.seat.createMany({
        data: generated,
        skipDuplicates: true
      });
      seats = await prisma.seat.findMany({
        where: { eventId },
        orderBy: [{ rowLabel: 'asc' }, { seatNumber: 'asc' }]
      });
    }

    return seats.map(toSeatDto);
  }

  async configureSeatLayout(eventId: string, input: ConfigureSeatsInput): Promise<SeatDto[]> {
    const event = await prisma.event.findUnique({ where: { id: eventId } });
    if (!event || event.status === 'DELETED') {
      throw new AppError('Event not found', 404, 'EVENT_NOT_FOUND');
    }

    const activeOrHeld = await prisma.seat.count({
      where: { eventId, status: { in: ['HELD', 'BOOKED'] } }
    });
    if (activeOrHeld > 0) {
      throw new AppError(
        'Cannot reconfigure seat layout while seats are held or booked',
        409,
        'SEATS_IN_USE'
      );
    }

    const seatsToCreate: Prisma.SeatCreateManyInput[] = [];
    for (const row of input.rows) {
      const price = new Prisma.Decimal(row.price);
      for (let num = 1; num <= row.count; num++) {
        seatsToCreate.push({
          eventId,
          rowLabel: row.rowLabel,
          seatNumber: `${row.rowLabel}${num}`,
          category: row.category,
          price,
          status: 'AVAILABLE'
        });
      }
    }

    const createdSeats = await prisma.$transaction(async (tx) => {
      await tx.seat.deleteMany({ where: { eventId } });
      await tx.seat.createMany({ data: seatsToCreate });
      await tx.event.update({
        where: { id: eventId },
        data: {
          totalSeats: seatsToCreate.length,
          availableSeats: seatsToCreate.length
        }
      });
      return tx.seat.findMany({
        where: { eventId },
        orderBy: [{ rowLabel: 'asc' }, { seatNumber: 'asc' }]
      });
    });

    return createdSeats.map(toSeatDto);
  }

  async holdSeats(userId: string, eventId: string, seatIds: string[]): Promise<HoldSeatsResult> {
    const uniqueSeatIds = Array.from(new Set(seatIds));
    const holdToken = crypto.randomUUID();
    const now = new Date();
    const holdExpiresAt = new Date(now.getTime() + HOLD_DURATION_MS);

    await releaseExpiredSeatHolds(eventId);

    const result = await prisma.$transaction(async (tx) => {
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
        requestedSeats: uniqueSeatIds.length,
        minSeatsPerBooking: event.minSeatsPerBooking,
        maxSeatsPerUser: event.maxSeatsPerUser
      });

      const updated = await tx.seat.updateMany({
        where: {
          id: { in: uniqueSeatIds },
          eventId,
          OR: [{ status: 'AVAILABLE' }, { status: 'HELD', holdExpiresAt: { lte: now } }]
        },
        data: {
          status: 'HELD',
          heldBy: userId,
          holdToken,
          holdExpiresAt
        }
      });

      if (updated.count !== uniqueSeatIds.length) {
        throw new AppError(
          'One or more selected seats are no longer available',
          409,
          'SEAT_NOT_AVAILABLE'
        );
      }

      const heldSeats = await tx.seat.findMany({
        where: { id: { in: uniqueSeatIds }, holdToken },
        orderBy: [{ rowLabel: 'asc' }, { seatNumber: 'asc' }]
      });

      const totalPrice = heldSeats.reduce(
        (sum, seat) => sum.add(seat.price),
        new Prisma.Decimal(0)
      );
      const unitPrice = totalPrice.div(heldSeats.length).toDecimalPlaces(2);

      const booking = await tx.booking.create({
        data: {
          bookingReference: generateBookingReference(),
          userId,
          eventId,
          ticketQuantity: heldSeats.length,
          unitPriceAtBooking: unitPrice,
          totalPrice,
          status: 'PENDING'
        }
      });

      await tx.seat.updateMany({
        where: { id: { in: uniqueSeatIds }, holdToken },
        data: { bookingId: booking.id }
      });

      const finalSeats = await tx.seat.findMany({
        where: { bookingId: booking.id },
        orderBy: [{ rowLabel: 'asc' }, { seatNumber: 'asc' }]
      });

      return {
        booking: toBookingDto(booking),
        seats: finalSeats.map(toSeatDto),
        holdToken,
        holdExpiresAt
      };
    });

    emitSeatUpdate(eventId, {
      action: 'seat:held',
      seatIds: uniqueSeatIds,
      bookingId: result.booking.id
    });

    return result;
  }

  async releaseSeats(userId: string, bookingId: string): Promise<{ released: boolean }> {
    const result = await prisma.$transaction(async (tx) => {
      const booking = await tx.booking.findUnique({ where: { id: bookingId } });
      if (!booking) {
        throw new AppError('Booking not found', 404, 'BOOKING_NOT_FOUND');
      }
      if (booking.userId !== userId) {
        throw new AppError('You are not authorized to release this hold', 403, 'FORBIDDEN');
      }
      if (booking.status !== 'PENDING') {
        throw new AppError('Only pending seat holds can be released', 409, 'BOOKING_NOT_PENDING');
      }

      await tx.seat.updateMany({
        where: { bookingId, heldBy: userId, status: 'HELD' },
        data: {
          status: 'AVAILABLE',
          heldBy: null,
          holdToken: null,
          holdExpiresAt: null,
          bookingId: null
        }
      });

      await tx.booking.update({
        where: { id: bookingId },
        data: { status: 'CANCELLED' }
      });

      return { released: true, eventId: booking.eventId };
    });

    emitSeatUpdate(result.eventId, { action: 'seat:released', bookingId });
    return { released: true };
  }
}
