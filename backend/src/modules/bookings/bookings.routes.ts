import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate';
import { validateBody, validateParams } from '../../middleware/validate';
import { BookingsController } from './bookings.controller';
import { bookingIdParamSchema } from './bookings.validation';
import { SeatsController } from '../seats/seats.controller';
import { holdSeatsSchema, releaseSeatsSchema } from '../seats/seats.validation';

export function createBookingsRouter(): Router {
  const router = Router();
  const controller = new BookingsController();
  const seatsController = new SeatsController();

  router.get('/me', authenticate, controller.listMyBookings);
  router.get('/:id', authenticate, validateParams(bookingIdParamSchema), controller.getById);
  router.post('/hold', authenticate, validateBody(holdSeatsSchema), seatsController.hold);
  router.post('/release', authenticate, validateBody(releaseSeatsSchema), seatsController.release);
  router.post('/:id/cancel', authenticate, validateParams(bookingIdParamSchema), controller.cancel);

  return router;
}
