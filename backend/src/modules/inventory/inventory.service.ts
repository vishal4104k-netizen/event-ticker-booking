import { prisma } from '../../config/database';
import { AppError } from '../../shared/errors/AppError';
import { EventDto, toEventDto } from '../events/events.service';

export class InventoryService {
  async addSeats(eventId: string, seats: number): Promise<EventDto> {
    const updated = await prisma.$transaction(async (tx) => {
      const result = await tx.event.updateMany({
        where: {
          id: eventId,
          status: { not: 'DELETED' }
        },
        data: {
          totalSeats: { increment: seats },
          availableSeats: { increment: seats }
        }
      });

      if (result.count === 0) {
        throw new AppError('Event not found', 404, 'EVENT_NOT_FOUND');
      }

      const event = await tx.event.findUnique({ where: { id: eventId } });
      if (!event) {
        throw new AppError('Event not found', 404, 'EVENT_NOT_FOUND');
      }

      return event;
    });

    return toEventDto(updated);
  }
}
