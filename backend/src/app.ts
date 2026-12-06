import cookieParser from 'cookie-parser';
import cors from 'cors';
import express, { Express } from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import { env } from './config/env.js';
import { DbPool } from './db/pool.js';
import { createAuthRouter } from './routes/auth.routes.js';
import { createOrganizationRouter } from './routes/organization.routes.js';
import { createUserRouter } from './routes/user.routes.js';
import { errorHandler } from './utils/errors.js';

export function createApp(db: DbPool): Express {
  const app = express();

  app.use(helmet());
  app.use(
    cors({
      origin: env.CORS_ORIGIN.split(',').map((s) => s.trim()),
      credentials: true,
    }),
  );
  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());

  if (env.NODE_ENV !== 'test') {
    const authLimiter = rateLimit({
      windowMs: 15 * 60 * 1000,
      max: 60,
      standardHeaders: true,
      legacyHeaders: false,
      message: {
        error: {
          code: 'RATE_LIMITED',
          message: 'Too many authentication requests, please try again later',
        },
      },
    });
    app.use('/api/auth', authLimiter);
  }

  app.get('/api/health', async (_req, res, next) => {
    try {
      await db.query('SELECT 1');
      res.json({ status: 'ok', database: 'connected' });
    } catch (err) {
      next(err);
    }
  });

  app.use('/api/auth', createAuthRouter(db));
  app.use('/api/organizations', createOrganizationRouter(db));
  app.use('/api/users', createUserRouter(db));

  app.use((_req, res) => {
    res.status(404).json({
      error: {
        code: 'NOT_FOUND',
        message: 'Endpoint not found',
      },
    });
  });

  app.use(errorHandler);

  return app;
}
