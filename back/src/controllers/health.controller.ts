import { Request, Response } from 'express';
import { prisma } from '../config/prisma';

export async function getHealth(_req: Request, res: Response): Promise<void> {
  const startTime = Date.now();
  let dbStatus: 'connected' | 'disconnected' = 'disconnected';
  let dbLatencyMs: number | null = null;
  let dbError: string | undefined;

  try {
    await prisma.$queryRaw`SELECT 1`;
    dbStatus = 'connected';
    dbLatencyMs = Date.now() - startTime;
  } catch (error) {
    dbError = error instanceof Error ? error.message : 'Database connection error';
  }

  const isHealthy = dbStatus === 'connected';

  res.status(isHealthy ? 200 : 503).json({
    success: isHealthy,
    data: {
      status: isHealthy ? 'ok' : 'degraded',
      uptimeSeconds: Math.floor(process.uptime()),
      timestamp: new Date().toISOString(),
      database: {
        status: dbStatus,
        ...(dbLatencyMs !== null ? { latencyMs: dbLatencyMs } : {}),
        ...(dbError ? { error: dbError } : {}),
      },
    },
  });
}
