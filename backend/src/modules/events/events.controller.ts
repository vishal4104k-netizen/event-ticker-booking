import { NextFunction, Request, Response } from 'express';
import { EventsService } from './events.service';
import { CreateEventInput, SearchEventsQuery, UpdateEventInput } from './events.validation';

export class EventsController {
  constructor(private readonly eventsService: EventsService = new EventsService()) {}

  create = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const event = await this.eventsService.createEvent(req.body as CreateEventInput);
      res.status(201).json({
        success: true,
        message: 'Event created successfully',
        data: event
      });
    } catch (error) {
      next(error);
    }
  };

  listUpcoming = async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const events = await this.eventsService.listUpcomingEvents();
      res.status(200).json({
        success: true,
        message: 'Upcoming events retrieved successfully',
        data: events
      });
    } catch (error) {
      next(error);
    }
  };

  search = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const result = await this.eventsService.searchEvents(
        req.query as unknown as SearchEventsQuery
      );
      res.status(200).json({
        success: true,
        message: 'Events retrieved successfully',
        data: result
      });
    } catch (error) {
      next(error);
    }
  };

  getById = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const event = await this.eventsService.getEventById(req.params.id as string);
      res.status(200).json({
        success: true,
        message: 'Event retrieved successfully',
        data: event
      });
    } catch (error) {
      next(error);
    }
  };

  update = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const event = await this.eventsService.updateEvent(
        req.params.id as string,
        req.body as UpdateEventInput
      );
      res.status(200).json({
        success: true,
        message: 'Event updated successfully',
        data: event
      });
    } catch (error) {
      next(error);
    }
  };

  remove = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const result = await this.eventsService.deleteEvent(req.params.id as string);
      res.status(200).json({
        success: true,
        message: result.softDeleted
          ? 'Event archived to preserve existing bookings'
          : 'Event deleted successfully',
        data: result
      });
    } catch (error) {
      next(error);
    }
  };
}
