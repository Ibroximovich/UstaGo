import http from 'http';
import { createApp } from './app';
import { env } from './config/env';
import { prisma } from './config/prisma';
import { startOrderExpiryScheduler } from './utils/orderExpiry';

import { startModerationWorker } from './services/moderationNotice.service';

const app = createApp();
const stopModeration = startModerationWorker();
const server = http.createServer(app);
let stopOrderExpiryScheduler: (() => void) | null = null;

async function startServer(): Promise<void> {
  stopOrderExpiryScheduler = startOrderExpiryScheduler();

  server.listen(env.PORT, () => {
    console.log(
      `[UstaTop Backend] Running in ${env.NODE_ENV} mode on http://localhost:${env.PORT}${env.API_PREFIX}`,
    );
  });
}

async function shutdown(signal: string): Promise<void> {
  console.log(`\n[UstaTop Backend] Received ${signal}. Shutting down gracefully...`);
  stopModeration();
  if (stopOrderExpiryScheduler) {
    stopOrderExpiryScheduler();
    stopOrderExpiryScheduler = null;
  }

  server.close(async () => {
    try {
      await prisma.$disconnect();
      console.log('[UstaTop Backend] Database connection closed.');
      process.exit(0);
    } catch (error) {
      console.error('[UstaTop Backend] Error while disconnecting Prisma:', error);
      process.exit(1);
    }
  });

  // Force exit if graceful shutdown takes too long
  setTimeout(() => {
    console.error('[UstaTop Backend] Forcefully shutting down after timeout.');
    process.exit(1);
  }, 10_000).unref();
}

process.on('SIGINT', () => {
  void shutdown('SIGINT');
});

process.on('SIGTERM', () => {
  void shutdown('SIGTERM');
});

process.on('unhandledRejection', (reason: unknown) => {
  console.error('[Unhandled Rejection]', reason);
});

process.on('uncaughtException', (error: Error) => {
  console.error('[Uncaught Exception]', error);
  process.exit(1);
});

void startServer();
