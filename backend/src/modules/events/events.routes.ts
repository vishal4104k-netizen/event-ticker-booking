import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate';
import { authorize } from '../../middleware/authorize';
import { validateBody, validateParams, validateQuery } from '../../middleware/validate';
import { EventsController } from './events.controller';
import {
  createEventSchema,
  eventIdParamSchema,
  searchEventsQuerySchema,
  updateEventSchema
} from './events.validation';

export function createEventsRouter(): Router {
  const router = Router();
  const controller = new EventsController();

  router.get('/', controller.listUpcoming);
  router.get('/search', validateQuery(searchEventsQuerySchema), controller.search);
  router.get('/:id', validateParams(eventIdParamSchema), controller.getById);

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

  return router;
}
