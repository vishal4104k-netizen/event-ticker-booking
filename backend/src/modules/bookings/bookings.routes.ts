import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate';
import { validateParams } from '../../middleware/validate';
import { BookingsController } from './bookings.controller';
import { bookingIdParamSchema } from './bookings.validation';

export function createBookingsRouter(): Router {
  const router = Router();
  const controller = new BookingsController();

  router.get('/me', authenticate, controller.listMyBookings);
  router.post('/:id/cancel', authenticate, validateParams(bookingIdParamSchema), controller.cancel);

  return router;
}
