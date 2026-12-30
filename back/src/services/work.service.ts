import { CompletionMode, Prisma } from '@prisma/client';
import { prisma } from '../config/prisma';
import { AppError } from '../utils/appError';
import { DEFAULT_TTL_HOURS } from '../utils/orderMatching';
import type { ComplaintInput, WorkAction } from '../validators/order.validator';
import { queueClosed, queueNewOrder, queueWork } from './orderNotice.service';

type Tx = Prisma.TransactionClient;
const day = 24 * 60 * 60 * 1000;
const changed = () => AppError.conflict('Buyurtma holati o‘zgargan. Sahifani yangilang.', 'WORK_CHANGED');
const denied = () => AppError.forbidden('Bu amal sizga ruxsat etilmagan.', 'WORK_FORBIDDEN');

// Serialize decisions on the same parent row as confirmMatch, close and withdrawal.
async function lockWork(tx: Tx, id: string) {
  await tx.$queryRaw`SELECT id FROM orders WHERE id=${id}::uuid FOR UPDATE`;
  const order = await tx.order.findUnique({
    where: { id },
    include: {
      selectedOffer: { select: { status: true, masterId: true, master: { select: {
        userId: true, verificationStatus: true, user: { select: { isActive: true } },
      } } } },
      complaints: { where: { status: 'OPEN' }, select: { reporterId: true } },
    },
  });
  if (!order) throw AppError.notFound('Buyurtma topilmadi.', 'ORDER_NOT_FOUND');
  return order;
}

function selected(order: Awaited<ReturnType<typeof lockWork>>, userId: string) {
  const offer = order.selectedOffer;
  return offer?.status === 'ACCEPTED' && offer.master.userId === userId &&
    offer.master.verificationStatus === 'APPROVED' && offer.master.user.isActive;
}

export async function cancelFinishNotices(tx: Tx, orderId: string) {
  await tx.moderationNotice.updateMany({
    where: { orderId, kind: { in: ['FINISH_REQUEST','FINISH_REMINDER','WORK_UNABLE'] }, sentAt: null, cancelledAt: null },
    data: { cancelledAt: new Date(), revision: { increment: 1 } },
  });
}

// Called only after taking the order row lock, by both the client and the scheduler.
export async function completeWork(tx: Tx, id: string, mode: CompletionMode, now: Date) {
  const order = await tx.order.update({
    where: { id, status: 'MATCHED', workStop: null },
    data: { status: 'COMPLETED', completedAt: now, completionMode: mode },
    select: { clientId: true, selectedOffer: { select: { master: { select: { userId: true } } } } },
  });
  if (!order.selectedOffer) throw changed();
  await cancelFinishNotices(tx, id);
  await queueWork(tx, id, order.selectedOffer.master.userId, 'WORK_DONE');
  if (mode === 'AUTO') await queueWork(tx, id, order.clientId, 'WORK_DONE');
}

export async function workAction(id: string, actor: string, action: WorkAction) {
  return prisma.$transaction(async tx => {
    const order = await lockWork(tx, id);
    const byMaster = action === 'REQUEST' || action === 'UNABLE';
    if (byMaster ? !selected(order, actor) : order.clientId !== actor) throw denied();
    if (order.status !== 'MATCHED' || order.selectedOffer?.status !== 'ACCEPTED') throw changed();
    const now = new Date();
    if (action === 'RESTART') {
      if (!order.objectedAt && !order.workStop) throw changed();
      if (!order.districtCode) throw AppError.conflict('Eski hudud aniq emas. Hududni tanlab yangi buyurtma yarating.', 'AREA_REQUIRED');
      await tx.order.update({ where: { id }, data: { status: 'CANCELLED', shareContact: false } });
      await cancelFinishNotices(tx, id);
      await queueClosed(tx, [id]);
      const next = await tx.order.create({
        data: {
          restartedFromId: id, type: 'BROADCAST', maxOffers: 5,
          excludedMasterIds: [...order.excludedMasterIds, order.selectedOffer.masterId],
          clientId: actor, title: order.title, categoryId: order.categoryId, description: order.description,
          preferredTime: order.preferredTime, district: order.district, address: order.address,
          regionCode: order.regionCode, districtCode: order.districtCode,
          locationLat: order.locationLat, locationLng: order.locationLng,
          createdAt: now, expiresAt: new Date(+now + DEFAULT_TTL_HOURS[order.preferredTime] * 3600000),
        }, select: { id: true },
      });
      // Copy sanitized bytes inside PostgreSQL, retaining display order and creating fresh image IDs.
      if (order.images.length) {
        const photos = await tx.$queryRaw<{ id: string }[]>`
          WITH originals AS (
            SELECT gen_random_uuid() AS id, p.data, array_position(o.images, p.id::text) AS pos
            FROM order_photos p JOIN orders o ON o.id=p.order_id WHERE o.id=${id}::uuid
          ), copied AS (
            INSERT INTO order_photos (id,order_id,data)
            SELECT id,${next.id}::uuid,data FROM originals RETURNING id
          )
          SELECT copied.id FROM copied JOIN originals USING (id) ORDER BY originals.pos
        `;
        if (photos.length !== order.images.length) throw changed();
        await tx.order.update({ where: { id: next.id }, data: { images: photos.map(p => p.id) } });
      }
      await queueNewOrder(tx, next.id);
      return next;
    }
    if (order.workStop) throw changed();
    if (action === 'REQUEST') {
      if (order.objectedAt) throw changed();
      if (!order.finishRequestedAt) {
        await tx.order.update({ where: { id }, data: { finishRequestedAt: now } });
        await queueWork(tx, id, order.clientId, 'FINISH_REQUEST');
      }
    } else if (action === 'CONTINUE') {
      if (!order.objectedAt || order.continuedAt) throw changed();
      // Continuing the work does not revoke the objection or restart the 48-hour clock.
      await tx.order.update({ where: { id }, data: { continuedAt: now } });
    } else if (action === 'OBJECT') {
      if (order.objectedAt) throw changed();
      await tx.order.update({ where: { id }, data: { objectedAt: now } });
      await cancelFinishNotices(tx, id);
    } else {
      await tx.order.update({ where: { id }, data: { workStop: action, shareContact: false } });
      await cancelFinishNotices(tx, id);
      if (action === 'UNABLE') await queueWork(tx, id, order.clientId, 'WORK_UNABLE');
    }
    return { id };
  });
}

export async function processWorkDeadlines(now = new Date()) {
  const due = await prisma.order.findMany({
    where: {
      status: 'MATCHED', finishRequestedAt: { lte: new Date(+now-day) },
      workStop: null, objectedAt: null, complaints: { none: { status: 'OPEN' } },
      OR: [{ finishRequestedAt: { lte: new Date(+now-2*day) } },
        { notices: { none: { kind: 'FINISH_REMINDER' } } }],
    }, select: { id: true }, orderBy: { finishRequestedAt: 'asc' }, take: 100,
  });
  for (const { id } of due) {
    await prisma.$transaction(async tx => {
      const order = await lockWork(tx, id);
      if (order.status !== 'MATCHED' || !order.finishRequestedAt || order.workStop ||
          order.objectedAt || order.complaints.length || order.selectedOffer?.status !== 'ACCEPTED') return;
      const elapsed = +now - +order.finishRequestedAt;
      if (elapsed >= 2*day) await completeWork(tx, id, 'AUTO', now);
      else if (elapsed >= day) await queueWork(tx, id, order.clientId, 'FINISH_REMINDER');
    });
  }
}

export async function complain(orderId: string, reporterId: string, input: ComplaintInput) {
  return prisma.$transaction(async tx => {
    const order = await lockWork(tx, orderId);
    const client = reporterId === order.clientId;
    if (!client && !selected(order, reporterId)) throw denied();
    if (!['MATCHED','COMPLETED','CANCELLED'].includes(order.status) ||
        order.selectedOffer?.status !== 'ACCEPTED') throw changed();
    if (client ? input.reason === 'CLIENT_ISSUE' : ['NO_SHOW','QUALITY'].includes(input.reason)) throw denied();
    if (order.complaints.some(c => c.reporterId === reporterId)) {
      throw AppError.conflict('Ochiq shikoyatingiz mavjud.', 'COMPLAINT_EXISTS');
    }
    return tx.complaint.create({ data: {
      orderId, reporterId, reason: input.reason, comment: input.comment || null, createdAt: new Date(),
    }, select: { id: true, status: true } });
  });
}
