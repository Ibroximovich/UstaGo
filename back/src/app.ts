import { wakeModerationWorker } from './services/moderationNotice.service';
import path from 'path';
import cors from 'cors';
import express, { Application } from 'express';
import helmet from 'helmet';
import morgan from 'morgan';
import { env } from './config/env';
import { errorHandler, notFoundHandler } from './middlewares/error.middleware';
import apiRoutes from './routes';

export function createApp(): Application {
  const app = express();

  app.disable('x-powered-by');
  app.use(
    helmet({
      // Allow frontend on another origin/subdomain to render uploaded images
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    }),
  );
  app.use(
    cors({
      origin: env.corsOrigins.includes('*') ? true : env.corsOrigins,
      credentials: true,
    }),
  );

  if (env.NODE_ENV !== 'test') {
    app.use(morgan(':method :status :response-time ms'));
  }

  app.use(express.json({ limit: '2mb' }));
  app.use(express.urlencoded({ extended: true, limit: '2mb' }));

  // Serve locally stored uploaded images publicly
  app.use('/uploads', express.static(path.resolve(env.UPLOAD_DIR)));

  // Wake only after a successful mutation has committed.
  app.use(env.API_PREFIX, (req, res, next) => {
    if (['POST','PATCH','DELETE'].includes(req.method) &&
        /^\/(orders|offers|telegram|admin\/complaints)(\/|$)/.test(req.path)) {
      res.once('finish', () => { if (res.statusCode < 300) wakeModerationWorker(); });
    }
    next();
  }, apiRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
