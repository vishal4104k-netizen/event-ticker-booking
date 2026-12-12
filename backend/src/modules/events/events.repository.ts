import { Event, Prisma } from '@prisma/client';
import { prisma } from '../../config/database';

export class EventsRepository {
  async findById(id: string): Promise<Event | null> {
    return prisma.event.findUnique({ where: { id } });
  }

  async findByEventCode(eventCode: string): Promise<Event | null> {
    return prisma.event.findUnique({ where: { eventCode } });
  }

  async findUpcoming(now: Date = new Date()): Promise<Event[]> {
    return prisma.event.findMany({
      where: {
        status: 'ACTIVE',
        startsAt: { gt: now }
      },
      orderBy: { startsAt: 'asc' }
    });
  }

  async searchUpcoming(params: {
    where: Prisma.EventWhereInput;
    orderBy: Prisma.EventOrderByWithRelationInput;
    skip: number;
    take: number;
  }): Promise<{ items: Event[]; total: number }> {
    const [items, total] = await prisma.$transaction([
      prisma.event.findMany({
        where: params.where,
        orderBy: params.orderBy,
        skip: params.skip,
        take: params.take
      }),
      prisma.event.count({ where: params.where })
    ]);

    return { items, total };
  }

  async create(data: Prisma.EventCreateInput): Promise<Event> {
    return prisma.event.create({ data });
  }

  async update(id: string, data: Prisma.EventUpdateInput): Promise<Event> {
    return prisma.event.update({
      where: { id },
      data
    });
  }

  async countBookings(eventId: string): Promise<number> {
    return prisma.booking.count({
      where: { eventId }
    });
  }

  async hardDelete(id: string): Promise<void> {
    await prisma.event.delete({ where: { id } });
  }

  async softDelete(id: string): Promise<Event> {
    return prisma.event.update({
      where: { id },
      data: { status: 'DELETED' }
    });
  }
}
