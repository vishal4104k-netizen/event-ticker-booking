import { Router } from 'express';
import { validateBody } from '../../middleware/validate';
import { AuthController } from './auth.controller';
import { loginSchema, refreshTokenSchema, registerSchema } from './auth.validation';

export function createAuthRouter(): Router {
  const router = Router();
  const controller = new AuthController();

  router.post('/register', validateBody(registerSchema), controller.register);
  router.post('/login', validateBody(loginSchema), controller.login);
  router.post('/refresh', validateBody(refreshTokenSchema), controller.refresh);
  router.post('/logout', validateBody(refreshTokenSchema), controller.logout);

  return router;
}
