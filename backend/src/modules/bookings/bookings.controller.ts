import { NextFunction, Request, Response } from 'express';
import { AppError } from '../../shared/errors/AppError';
import { BookingsService } from './bookings.service';
import { BookTicketsInput } from './bookings.validation';

export class BookingsController {
  constructor(private readonly bookingsService: BookingsService = new BookingsService()) {}

  book = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.user) {
        throw new AppError('Authentication required', 401, 'UNAUTHENTICATED');
      }
      const { tickets } = req.body as BookTicketsInput;
      const booking = await this.bookingsService.bookTickets(
        req.user.userId,
        req.params.id as string,
        tickets
      );

      res.status(201).json({
        success: true,
        message: 'Booking confirmed',
        data: booking
      });
    } catch (error) {
      next(error);
    }
  };
}
