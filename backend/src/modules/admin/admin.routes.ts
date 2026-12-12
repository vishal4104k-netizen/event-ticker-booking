import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate';
import { authorize } from '../../middleware/authorize';
import { validateBody, validateParams, validateQuery } from '../../middleware/validate';
import { AdminController } from './admin.controller';
import {
  adminBookingsQuerySchema,
  updateUserRoleSchema,
  userIdParamSchema
} from './admin.validation';

export function createAdminRouter(): Router {
  const router = Router();
  const controller = new AdminController();

  router.use(authenticate);

  router.get('/dashboard', authorize('ADMIN', 'SUPER_ADMIN'), controller.dashboard);
  router.get(
    '/bookings',
    authorize('ADMIN', 'SUPER_ADMIN'),
    validateQuery(adminBookingsQuerySchema),
    controller.bookings
  );
  router.get('/reports', authorize('ADMIN', 'SUPER_ADMIN'), controller.reports);
  router.get('/users', authorize('ADMIN', 'SUPER_ADMIN'), controller.users);

  router.patch(
    '/users/:id/role',
    authorize('SUPER_ADMIN'),
    validateParams(userIdParamSchema),
    validateBody(updateUserRoleSchema),
    controller.updateUserRole
  );
  router.get('/audit-logs', authorize('SUPER_ADMIN'), controller.auditLogs);

  return router;
}
