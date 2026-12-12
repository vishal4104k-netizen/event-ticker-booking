import { NextFunction, Request, Response } from 'express';
import { AppError } from '../../shared/errors/AppError';
import { SeatsService } from './seats.service';
import { ConfigureSeatsInput, HoldSeatsInput, ReleaseSeatsInput } from './seats.validation';

export class SeatsController {
  constructor(private readonly seatsService: SeatsService = new SeatsService()) {}

  listByEvent = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const seats = await this.seatsService.getEventSeats(req.params.id as string);
      res.status(200).json({
        success: true,
        message: 'Event seats retrieved successfully',
        data: seats
      });
    } catch (error) {
      next(error);
    }
  };

  configure = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const seats = await this.seatsService.configureSeatLayout(
        req.params.id as string,
        req.body as ConfigureSeatsInput
      );
      res.status(200).json({
        success: true,
        message: 'Seat layout configured successfully',
        data: seats
      });
    } catch (error) {
      next(error);
    }
  };

  hold = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.user) {
        throw new AppError('Authentication required', 401, 'UNAUTHENTICATED');
      }
      const { eventId, seatIds } = req.body as HoldSeatsInput;
      const result = await this.seatsService.holdSeats(req.user.userId, eventId, seatIds);
      res.status(201).json({
        success: true,
        message: 'Seats held for 5 minutes',
        data: result
      });
    } catch (error) {
      next(error);
    }
  };

  release = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.user) {
        throw new AppError('Authentication required', 401, 'UNAUTHENTICATED');
      }
      const { bookingId } = req.body as ReleaseSeatsInput;
      const result = await this.seatsService.releaseSeats(req.user.userId, bookingId);
      res.status(200).json({
        success: true,
        message: 'Held seats released successfully',
        data: result
      });
    } catch (error) {
      next(error);
    }
  };
}
