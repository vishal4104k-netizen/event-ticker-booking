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
      const idempotencyKey = req.header('Idempotency-Key')?.trim() || undefined;
      const booking = await this.bookingsService.bookTickets(
        req.user.userId,
        req.params.id as string,
        tickets,
        idempotencyKey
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

  listMyBookings = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.user) {
        throw new AppError('Authentication required', 401, 'UNAUTHENTICATED');
      }
      const bookings = await this.bookingsService.listUserBookings(req.user.userId);
      res.status(200).json({
        success: true,
        message: 'Bookings retrieved successfully',
        data: bookings
      });
    } catch (error) {
      next(error);
    }
  };

  getById = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.user) {
        throw new AppError('Authentication required', 401, 'UNAUTHENTICATED');
      }
      const booking = await this.bookingsService.getBookingById(
        req.user.userId,
        req.user.role,
        req.params.id as string
      );
      res.status(200).json({
        success: true,
        message: 'Booking retrieved successfully',
        data: booking
      });
    } catch (error) {
      next(error);
    }
  };

  cancel = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.user) {
        throw new AppError('Authentication required', 401, 'UNAUTHENTICATED');
      }
      const booking = await this.bookingsService.cancelBooking(
        req.user.userId,
        req.params.id as string
      );
      res.status(200).json({
        success: true,
        message: 'Booking cancelled successfully',
        data: booking
      });
    } catch (error) {
      next(error);
    }
  };
}
