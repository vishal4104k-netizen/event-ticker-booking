import express, { Express, Request, Response } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { env } from './config/environment';
import { errorHandler, notFoundHandler } from './middleware/errorHandler';
import { requestLogger } from './middleware/requestLogger';
import { apiLimiter, authLimiter } from './middleware/rateLimiter';
import { createAuthRouter } from './modules/auth/auth.routes';
import { createEventsRouter } from './modules/events/events.routes';
import { createBookingsRouter } from './modules/bookings/bookings.routes';

export interface CreateAppOptions {
  enableRateLimit?: boolean;
}

export function createApp(options: CreateAppOptions = {}): Express {
  const app = express();
  const shouldRateLimit = options.enableRateLimit ?? env.NODE_ENV !== 'test';

  app.use(helmet());
  app.use(
    cors({
      origin: env.CORS_ORIGIN,
      credentials: true
    })
  );
  app.use(express.json({ limit: '1mb' }));
  app.use(requestLogger);

  if (shouldRateLimit) {
    app.use(apiLimiter);
  }

  app.get('/health', (_req: Request, res: Response) => {
    res.status(200).json({
      success: true,
      message: 'Service is healthy',
      data: {
        status: 'ok',
        timestamp: new Date().toISOString()
      }
    });
  });

  if (shouldRateLimit) {
    app.use('/api/auth', authLimiter, createAuthRouter());
  } else {
    app.use('/api/auth', createAuthRouter());
  }
  app.use('/api/events', createEventsRouter());
  app.use('/api/bookings', createBookingsRouter());

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
