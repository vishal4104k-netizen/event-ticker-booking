import { Prisma, UserRole } from '@prisma/client';
import { prisma } from '../../config/database';
import { AppError } from '../../shared/errors/AppError';
import { auditLogService } from '../audit/audit.service';
import { AdminBookingsQuery } from './admin.validation';

export class AdminService {
  async getDashboardStats() {
    const [totalEvents, totalBookings, confirmedBookings, revenueAgg, seatsAgg] = await Promise.all(
      [
        prisma.event.count({ where: { status: { not: 'DELETED' } } }),
        prisma.booking.count(),
        prisma.booking.count({ where: { status: 'CONFIRMED' } }),
        prisma.booking.aggregate({
          where: { status: 'CONFIRMED' },
          _sum: { totalPrice: true }
        }),
        prisma.event.aggregate({
          where: { status: { not: 'DELETED' } },
          _sum: { totalSeats: true, availableSeats: true }
        })
      ]
    );

    const totalSeats = seatsAgg._sum.totalSeats ?? 0;
    const availableSeats = seatsAgg._sum.availableSeats ?? 0;
    const bookedSeats = Math.max(0, totalSeats - availableSeats);

    return {
      totalEvents,
      totalBookings,
      confirmedBookings,
      totalRevenue: (revenueAgg._sum.totalPrice ?? new Prisma.Decimal(0)).toFixed(2),
      totalSeats,
      availableSeats,
      bookedSeats
    };
  }

  async listAllBookings(query: AdminBookingsQuery) {
    const createdAtFilter: Prisma.DateTimeFilter = {};
    if (query.startDate) createdAtFilter.gte = new Date(query.startDate);
    if (query.endDate) createdAtFilter.lte = new Date(query.endDate);

    const where: Prisma.BookingWhereInput = {
      ...(query.eventId ? { eventId: query.eventId } : {}),
      ...(query.status ? { status: query.status } : {}),
      ...(query.startDate || query.endDate ? { createdAt: createdAtFilter } : {}),
      ...(query.q
        ? {
            OR: [
              { bookingReference: { contains: query.q, mode: 'insensitive' } },
              { user: { email: { contains: query.q, mode: 'insensitive' } } },
              { user: { name: { contains: query.q, mode: 'insensitive' } } }
            ]
          }
        : {})
    };

    const skip = (query.page - 1) * query.limit;
    const [items, total] = await prisma.$transaction([
      prisma.booking.findMany({
        where,
        include: {
          user: { select: { id: true, name: true, email: true, role: true } },
          event: { select: { id: true, eventCode: true, name: true, venue: true, startsAt: true } },
          seats: { select: { id: true, seatNumber: true, category: true, price: true } },
          payments: { select: { id: true, status: true, providerOrderId: true, amount: true } }
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: query.limit
      }),
      prisma.booking.count({ where })
    ]);

    return {
      items: items.map((b) => ({
        ...b,
        unitPriceAtBooking: b.unitPriceAtBooking.toFixed(2),
        totalPrice: b.totalPrice.toFixed(2),
        seats: b.seats.map((s) => ({ ...s, price: s.price.toFixed(2) })),
        payments: b.payments.map((p) => ({ ...p, amount: p.amount.toFixed(2) }))
      })),
      pagination: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: total === 0 ? 0 : Math.ceil(total / query.limit)
      }
    };
  }

  async getEventReports() {
    const events = await prisma.event.findMany({
      where: { status: { not: 'DELETED' } },
      orderBy: { startsAt: 'asc' },
      include: {
        bookings: {
          where: { status: 'CONFIRMED' },
          select: { totalPrice: true, ticketQuantity: true }
        }
      }
    });

    return events.map((ev) => {
      const revenue = ev.bookings.reduce((sum, b) => sum.add(b.totalPrice), new Prisma.Decimal(0));
      const bookedSeats = ev.totalSeats - ev.availableSeats;
      return {
        eventId: ev.id,
        eventCode: ev.eventCode,
        name: ev.name,
        venue: ev.venue,
        startsAt: ev.startsAt,
        totalSeats: ev.totalSeats,
        availableSeats: ev.availableSeats,
        bookedSeats,
        confirmedBookings: ev.bookings.length,
        revenue: revenue.toFixed(2)
      };
    });
  }

  async listUsers() {
    return prisma.user.findMany({
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        createdAt: true
      },
      orderBy: { createdAt: 'desc' }
    });
  }

  async updateUserRole(actorId: string, targetUserId: string, role: UserRole) {
    const existing = await prisma.user.findUnique({ where: { id: targetUserId } });
    if (!existing) {
      throw new AppError('User not found', 404, 'USER_NOT_FOUND');
    }

    const updated = await prisma.user.update({
      where: { id: targetUserId },
      data: { role },
      select: { id: true, name: true, email: true, role: true, createdAt: true }
    });

    await auditLogService.log({
      actorId,
      action: 'USER_ROLE_UPDATED',
      targetType: 'USER',
      targetId: targetUserId,
      metadata: { previousRole: existing.role, newRole: role }
    });

    return updated;
  }

  async getAuditLogs(limit = 100) {
    return prisma.auditLog.findMany({
      include: {
        actor: { select: { id: true, name: true, email: true, role: true } }
      },
      orderBy: { createdAt: 'desc' },
      take: limit
    });
  }
}
