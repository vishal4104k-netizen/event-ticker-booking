import express, { Express, Request, Response } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { env } from './config/environment';
import { errorHandler, notFoundHandler } from './middleware/errorHandler';
import { createAuthRouter } from './modules/auth/auth.routes';
import { createEventsRouter } from './modules/events/events.routes';
import { createBookingsRouter } from './modules/bookings/bookings.routes';

export function createApp(): Express {
  const app = express();

  app.use(helmet());
  app.use(
    cors({
      origin: env.CORS_ORIGIN,
      credentials: true
    })
  );
  app.use(express.json({ limit: '1mb' }));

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

  app.use('/api/auth', createAuthRouter());
  app.use('/api/events', createEventsRouter());
  app.use('/api/bookings', createBookingsRouter());

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
