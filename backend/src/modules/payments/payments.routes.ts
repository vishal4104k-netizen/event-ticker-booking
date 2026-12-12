import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate';
import { validateBody } from '../../middleware/validate';
import { PaymentsController } from './payments.controller';
import { createOrderSchema, verifyPaymentSchema } from './payments.validation';

export function createPaymentsRouter(): Router {
  const router = Router();
  const controller = new PaymentsController();

  router.post(
    '/create-order',
    authenticate,
    validateBody(createOrderSchema),
    controller.createOrder
  );
  router.post('/verify', authenticate, validateBody(verifyPaymentSchema), controller.verify);
  router.post('/webhook', controller.webhook);

  return router;
}
