import { OrderStatus, Prisma } from '@prisma/client';
import { prisma } from '../config/prisma';

type DbClient = typeof prisma | Prisma.TransactionClient;

/**
 * Lazily marks any OPEN orders whose expiresAt has passed as EXPIRED.
 */
export async function expireOverdueOrders(db: DbClient = prisma): Promise<number> {
  const result = await db.order.updateMany({
    where: {
      status: OrderStatus.OPEN,
      expiresAt: {
        lte: new Date(),
      },
    },
    data: {
      status: OrderStatus.EXPIRED,
    },
  });

  return result.count;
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
      if (expiredCount > 0) {
        console.log(`[OrderExpiry] Marked ${expiredCount} overdue order(s) as EXPIRED.`);
      }
    } catch (error) {
      console.error('[OrderExpiry] Failed to expire overdue orders:', error);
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
