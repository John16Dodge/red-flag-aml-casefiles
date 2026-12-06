import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { env } from './config/env.js';
import { createStore } from './db/store.js';
import { buildAuthMiddleware } from './middleware/auth.js';
import { createHealthRouter } from './routes/health.js';
import { createAuthRouter } from './routes/auth.js';
import { createGameRouter } from './routes/game.js';
import { createCommunityRouter } from './routes/community.js';
import { createAdminRouter } from './routes/admin.js';

export function createApp(customStore = null) {
  const store = customStore || createStore();
  const app = express();

  app.set('trust proxy', 1);
  app.use(helmet());
  app.use(
    cors({
      origin: env.clientOrigin.split(',').map((o) => o.trim()),
      credentials: true
    })
  );
  app.use(express.json({ limit: '1mb' }));

  // Rate limiters for logins and submissions (NFR-8)
  const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 30,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many authentication attempts. Please wait a few minutes.' }
  });

  const submissionLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 20,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Submission rate limit reached. Please try again shortly.' }
  });

  const authMw = buildAuthMiddleware(store);

  app.use('/api', createHealthRouter(store));
  app.use('/api', createAuthRouter(store, { ...authMw, authLimiter }));
  app.use('/api', createGameRouter(store, authMw));
  app.use('/api', createCommunityRouter(store, { ...authMw, submissionLimiter }));
  app.use('/api', createAdminRouter(store, authMw));

  app.use((err, _req, res, _next) => {
    console.error('Unhandled error:', err);
    res.status(500).json({ error: 'Internal server error.' });
  });

  return { app, store };
}
