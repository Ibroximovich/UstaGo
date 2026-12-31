import { wakeModerationWorker } from '../services/moderationNotice.service';
import { OrderStatus, Prisma } from '@prisma/client';
import { prisma } from '../config/prisma';

import { processWorkDeadlines } from '../services/work.service';
import { queueClosed } from '../services/orderNotice.service';
import { AppError } from './appError';

// A null result signals that the locked order was expired by this transaction.
// Only raise the HTTP conflict after PostgreSQL has committed the status change.
export async function orderTransaction<T>(work: (tx: Prisma.TransactionClient) => Promise<T | null>): Promise<T> {
  const result = await prisma.$transaction(work);
  if (result === null) throw AppError.conflict('Buyurtma muddati tugagan.', 'ORDER_EXPIRED');
  return result;
}

type DbClient = typeof prisma | Prisma.TransactionClient;

/**
 * Lazily marks any OPEN orders whose expiresAt has passed as EXPIRED.
 */
export async function expireOverdueOrders(db: DbClient = prisma, id?: string): Promise<number> {
  const expire = async (tx: Prisma.TransactionClient) => {
    const rows = await tx.order.updateManyAndReturn({
      where: { id, status: OrderStatus.OPEN, expiresAt: { lte: new Date() } },
      data: { status: OrderStatus.EXPIRED },
      select: { id: true },
    });
    await queueClosed(tx, rows.map(order => order.id), true);
    return rows.length;
  };
  return '$transaction' in db ? db.$transaction(expire) : expire(db);
}

/**
 * Starts a lightweight periodic cleanup job that expires overdue OPEN orders.
 * Prevents overlapping runs and returns a cleanup function to clear the interval.
 */
export function startOrderExpiryScheduler(intervalMs = 60_000): () => void {
  let isRunning = false;

  const timer = setInterval(async () => {
    if (isRunning) {
      return;
    }
    isRunning = true;
    try {
      const expiredCount = await expireOverdueOrders();
      await processWorkDeadlines();
      wakeModerationWorker();
      if (expiredCount > 0) {
        console.log(`[OrderExpiry] Marked ${expiredCount} overdue order(s) as EXPIRED.`);
      }
    } catch {
      console.error('[OrderExpiry] Failed to expire overdue orders');
    } finally {
      isRunning = false;
    }
  }, intervalMs);

  // Allow Node.js process to exit naturally if this timer is the only handle left
  timer.unref();

  return () => {
    clearInterval(timer);
  };
}
