import { Event, EventStatus, Prisma } from '@prisma/client';
import { AppError } from '../../shared/errors/AppError';
import {
  CACHE_KEYS,
  cacheService,
  DEFAULT_CACHE_TTL_SECONDS
} from '../../shared/cache/cacheService';
import { EventsRepository } from './events.repository';
import { CreateEventInput, SearchEventsQuery, UpdateEventInput } from './events.validation';

export interface EventDto {
  id: string;
  eventCode: string;
  name: string;
  description: string;
  venue: string;
  category: string;
  startsAt: Date;
  endsAt: Date;
  ticketPrice: string;
  totalSeats: number;
  availableSeats: number;
  minSeatsPerBooking: number;
  maxSeatsPerUser: number;
  status: EventStatus;
  createdAt: Date;
  updatedAt: Date;
}

export interface DeleteEventResult {
  deleted: boolean;
  softDeleted: boolean;
}

export interface SearchEventsResult {
  items: EventDto[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export function toEventDto(event: Event): EventDto {
  return {
    id: event.id,
    eventCode: event.eventCode,
    name: event.name,
    description: event.description,
    venue: event.venue,
    category: event.category,
    startsAt: event.startsAt,
    endsAt: event.endsAt,
    ticketPrice: event.ticketPrice.toFixed(2),
    totalSeats: event.totalSeats,
    availableSeats: event.availableSeats,
    minSeatsPerBooking: event.minSeatsPerBooking,
    maxSeatsPerUser: event.maxSeatsPerUser,
    status: event.status,
    createdAt: event.createdAt,
    updatedAt: event.updatedAt
  };
}

export class EventsService {
  constructor(private readonly eventsRepository: EventsRepository = new EventsRepository()) {}

  async createEvent(input: CreateEventInput): Promise<EventDto> {
    const existing = await this.eventsRepository.findByEventCode(input.eventCode);
    if (existing) {
      throw new AppError(
        `Event with code '${input.eventCode}' already exists`,
        409,
        'EVENT_CODE_ALREADY_EXISTS'
      );
    }

    const created = await this.eventsRepository.create({
      eventCode: input.eventCode,
      name: input.name,
      description: input.description,
      venue: input.venue,
      category: input.category,
      startsAt: new Date(input.startsAt),
      endsAt: new Date(input.endsAt),
      ticketPrice: new Prisma.Decimal(input.ticketPrice),
      totalSeats: input.totalSeats,
      availableSeats: input.totalSeats,
      minSeatsPerBooking: input.minSeatsPerBooking,
      maxSeatsPerUser: input.maxSeatsPerUser,
      status: 'ACTIVE'
    });

    await cacheService.invalidateEventCaches(created.id);
    return toEventDto(created);
  }

  async listUpcomingEvents(): Promise<EventDto[]> {
    const cached = await cacheService.getJson<EventDto[]>(CACHE_KEYS.upcomingEvents);
    if (cached) {
      return cached;
    }

    const events = await this.eventsRepository.findUpcoming();
    const dtos = events.map(toEventDto);
    await cacheService.setJson(CACHE_KEYS.upcomingEvents, dtos, DEFAULT_CACHE_TTL_SECONDS);
    return dtos;
  }

  async searchEvents(query: SearchEventsQuery): Promise<SearchEventsResult> {
    const now = new Date();
    const startsAtFilter: Prisma.DateTimeFilter = { gt: now };
    if (query.startDate) {
      const start = new Date(query.startDate);
      startsAtFilter.gte = start > now ? start : now;
    }
    if (query.endDate) {
      startsAtFilter.lte = new Date(query.endDate);
    }

    const ticketPriceFilter: Prisma.DecimalFilter = {};
    if (query.minPrice !== undefined) {
      ticketPriceFilter.gte = new Prisma.Decimal(query.minPrice);
    }
    if (query.maxPrice !== undefined) {
      ticketPriceFilter.lte = new Prisma.Decimal(query.maxPrice);
    }

    const where: Prisma.EventWhereInput = {
      status: 'ACTIVE',
      startsAt: startsAtFilter,
      ...(query.q
        ? {
            OR: [
              { name: { contains: query.q, mode: 'insensitive' } },
              { venue: { contains: query.q, mode: 'insensitive' } },
              { category: { contains: query.q, mode: 'insensitive' } }
            ]
          }
        : {}),
      ...(query.name ? { name: { contains: query.name, mode: 'insensitive' } } : {}),
      ...(query.venue ? { venue: { contains: query.venue, mode: 'insensitive' } } : {}),
      ...(query.category ? { category: { equals: query.category, mode: 'insensitive' } } : {}),
      ...(query.minPrice !== undefined || query.maxPrice !== undefined
        ? { ticketPrice: ticketPriceFilter }
        : {})
    };

    const skip = (query.page - 1) * query.limit;
    const orderBy: Prisma.EventOrderByWithRelationInput = {
      [query.sortBy]: query.sortOrder
    };

    const { items, total } = await this.eventsRepository.searchUpcoming({
      where,
      orderBy,
      skip,
      take: query.limit
    });

    return {
      items: items.map(toEventDto),
      pagination: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: total === 0 ? 0 : Math.ceil(total / query.limit)
      }
    };
  }

  async getEventById(id: string): Promise<EventDto> {
    const cacheKey = CACHE_KEYS.eventDetail(id);
    const cached = await cacheService.getJson<EventDto>(cacheKey);
    if (cached) {
      return cached;
    }

    const event = await this.eventsRepository.findById(id);
    if (!event || event.status === 'DELETED') {
      throw new AppError('Event not found', 404, 'EVENT_NOT_FOUND');
    }
    const dto = toEventDto(event);
    await cacheService.setJson(cacheKey, dto, DEFAULT_CACHE_TTL_SECONDS);
    return dto;
  }

  async updateEvent(id: string, input: UpdateEventInput): Promise<EventDto> {
    const existing = await this.eventsRepository.findById(id);
    if (!existing || existing.status === 'DELETED') {
      throw new AppError('Event not found', 404, 'EVENT_NOT_FOUND');
    }

    if (input.eventCode && input.eventCode !== existing.eventCode) {
      const codeOwner = await this.eventsRepository.findByEventCode(input.eventCode);
      if (codeOwner) {
        throw new AppError(
          `Event with code '${input.eventCode}' already exists`,
          409,
          'EVENT_CODE_ALREADY_EXISTS'
        );
      }
    }

    const effectiveStartsAt = input.startsAt ? new Date(input.startsAt) : existing.startsAt;
    const effectiveEndsAt = input.endsAt ? new Date(input.endsAt) : existing.endsAt;
    if (effectiveEndsAt <= effectiveStartsAt) {
      throw new AppError('endsAt must be after startsAt', 400, 'VALIDATION_ERROR');
    }

    const effectiveMinSeats = input.minSeatsPerBooking ?? existing.minSeatsPerBooking;
    const effectiveMaxSeats = input.maxSeatsPerUser ?? existing.maxSeatsPerUser;
    if (effectiveMaxSeats < effectiveMinSeats) {
      throw new AppError(
        'maxSeatsPerUser must be greater than or equal to minSeatsPerBooking',
        400,
        'VALIDATION_ERROR'
      );
    }

    let nextAvailableSeats: number | undefined;
    if (input.totalSeats !== undefined) {
      const bookedSeats = existing.totalSeats - existing.availableSeats;
      if (input.totalSeats < bookedSeats) {
        throw new AppError(
          `totalSeats cannot be less than already booked seats (${bookedSeats})`,
          409,
          'INVALID_SEAT_CAPACITY'
        );
      }
      nextAvailableSeats = input.totalSeats - bookedSeats;
    }

    const updated = await this.eventsRepository.update(id, {
      ...(input.eventCode !== undefined ? { eventCode: input.eventCode } : {}),
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.description !== undefined ? { description: input.description } : {}),
      ...(input.venue !== undefined ? { venue: input.venue } : {}),
      ...(input.category !== undefined ? { category: input.category } : {}),
      ...(input.startsAt !== undefined ? { startsAt: effectiveStartsAt } : {}),
      ...(input.endsAt !== undefined ? { endsAt: effectiveEndsAt } : {}),
      ...(input.ticketPrice !== undefined
        ? { ticketPrice: new Prisma.Decimal(input.ticketPrice) }
        : {}),
      ...(input.totalSeats !== undefined ? { totalSeats: input.totalSeats } : {}),
      ...(nextAvailableSeats !== undefined ? { availableSeats: nextAvailableSeats } : {}),
      ...(input.minSeatsPerBooking !== undefined
        ? { minSeatsPerBooking: input.minSeatsPerBooking }
        : {}),
      ...(input.maxSeatsPerUser !== undefined ? { maxSeatsPerUser: input.maxSeatsPerUser } : {})
    });

    await cacheService.invalidateEventCaches(id);
    return toEventDto(updated);
  }

  async deleteEvent(id: string): Promise<DeleteEventResult> {
    const existing = await this.eventsRepository.findById(id);
    if (!existing || existing.status === 'DELETED') {
      throw new AppError('Event not found', 404, 'EVENT_NOT_FOUND');
    }

    const bookingCount = await this.eventsRepository.countBookings(id);
    if (bookingCount > 0) {
      await this.eventsRepository.softDelete(id);
      await cacheService.invalidateEventCaches(id);
      return { deleted: true, softDeleted: true };
    }

    await this.eventsRepository.hardDelete(id);
    await cacheService.invalidateEventCaches(id);
    return { deleted: true, softDeleted: false };
  }
}
