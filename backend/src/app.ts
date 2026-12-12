import express, { Express, Request, Response } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import swaggerUi from 'swagger-ui-express';
import { env } from './config/environment';
import { prisma } from './config/database';
import { openApiSpec } from './config/swagger';
import { cacheService } from './shared/cache/cacheService';
import { errorHandler, notFoundHandler } from './middleware/errorHandler';
import { requestLogger } from './middleware/requestLogger';
import { apiLimiter, authLimiter } from './middleware/rateLimiter';
import { createAuthRouter } from './modules/auth/auth.routes';
import { createEventsRouter } from './modules/events/events.routes';
import { createBookingsRouter } from './modules/bookings/bookings.routes';
import { createPaymentsRouter } from './modules/payments/payments.routes';
import { createAdminRouter } from './modules/admin/admin.routes';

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

  app.get('/api-docs.json', (_req: Request, res: Response) => {
    res.status(200).json(openApiSpec);
  });
  app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(openApiSpec));

  if (shouldRateLimit) {
    app.use(apiLimiter);
  }

  app.get('/health', async (_req: Request, res: Response) => {
    let database: 'up' | 'down' = 'up';
    try {
      await prisma.$queryRaw`SELECT 1`;
    } catch {
      database = 'down';
    }

    const redis = await cacheService.ping();
    const healthy = database === 'up';

    res.status(healthy ? 200 : 503).json({
      success: healthy,
      message: healthy ? 'Service is healthy' : 'Service is degraded',
      data: {
        status: healthy ? 'ok' : 'degraded',
        database,
        redis,
        timestamp: new Date().toISOString()
      }
    });
  });

  app.get('/api-docs.json', (_req: Request, res: Response) => {
    res.status(200).json(openApiSpec);
  });
  app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(openApiSpec));

  if (shouldRateLimit) {
    app.use('/api/auth', authLimiter, createAuthRouter());
  } else {
    app.use('/api/auth', createAuthRouter());
  }
  app.use('/api/events', createEventsRouter());
  app.use('/api/bookings', createBookingsRouter());
  app.use('/api/payments', createPaymentsRouter());
  app.use('/api/admin', createAdminRouter());

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
