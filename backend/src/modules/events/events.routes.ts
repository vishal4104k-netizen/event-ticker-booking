import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate';
import { authorize } from '../../middleware/authorize';
import { validateBody, validateParams, validateQuery } from '../../middleware/validate';
import { EventsController } from './events.controller';
import { InventoryController } from '../inventory/inventory.controller';
import { addSeatsSchema } from '../inventory/inventory.validation';
import { BookingsController } from '../bookings/bookings.controller';
import { bookTicketsSchema } from '../bookings/bookings.validation';
import { SeatsController } from '../seats/seats.controller';
import { configureSeatsSchema } from '../seats/seats.validation';
import {
  createEventSchema,
  eventIdParamSchema,
  searchEventsQuerySchema,
  updateEventSchema
} from './events.validation';

export function createEventsRouter(): Router {
  const router = Router();
  const controller = new EventsController();
  const inventoryController = new InventoryController();
  const bookingsController = new BookingsController();
  const seatsController = new SeatsController();

  router.get('/', controller.listUpcoming);
  router.get('/search', validateQuery(searchEventsQuerySchema), controller.search);
  router.get('/:id/seats', validateParams(eventIdParamSchema), seatsController.listByEvent);
  router.get('/:id', validateParams(eventIdParamSchema), controller.getById);

  router.post(
    '/:id/seats/configure',
    authenticate,
    authorize('ADMIN', 'SUPER_ADMIN'),
    validateParams(eventIdParamSchema),
    validateBody(configureSeatsSchema),
    seatsController.configure
  );

  router.post(
    '/',
    authenticate,
    authorize('ADMIN'),
    validateBody(createEventSchema),
    controller.create
  );
  router.put(
    '/:id',
    authenticate,
    authorize('ADMIN'),
    validateParams(eventIdParamSchema),
    validateBody(updateEventSchema),
    controller.update
  );
  router.delete(
    '/:id',
    authenticate,
    authorize('ADMIN'),
    validateParams(eventIdParamSchema),
    controller.remove
  );
  router.post(
    '/:id/add-seats',
    authenticate,
    authorize('ADMIN'),
    validateParams(eventIdParamSchema),
    validateBody(addSeatsSchema),
    inventoryController.addSeats
  );
  router.post(
    '/:id/book',
    authenticate,
    validateParams(eventIdParamSchema),
    validateBody(bookTicketsSchema),
    bookingsController.book
  );

  return router;
}
