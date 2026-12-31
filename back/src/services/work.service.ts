import { Prisma } from '@prisma/client';
import { prisma } from '../config/prisma';
import { AppError } from '../utils/appError';
import { DEFAULT_TTL_HOURS } from '../utils/orderMatching';
import type { ComplaintInput, WorkAction } from '../validators/order.validator';
import { randomBytes } from 'node:crypto';
import { hour, future } from '../utils/appointment';
import type { ShareInput } from '../validators/order.validator';
import { cycle, queueAdmin, queueTimers, queueClosed, queueNewOrder, queueWork } from './orderNotice.service';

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

export async function cancelFinishNotices(tx: Tx, orderId: string, reason: string) {
  // Keep API acceptance timestamps intact. Retire obsolete keyboards in the same outbox.
  await tx.$executeRaw`
    INSERT INTO moderation_notices(id,order_id,recipient_id,kind,event_key,revision,message,next_attempt_at)
    SELECT gen_random_uuid(),order_id,recipient_id,'RETIRE',id::text,1,'',now() AT TIME ZONE 'UTC'
    FROM moderation_notices WHERE order_id=${orderId}::uuid AND kind IN ('WORK_PROMPT','FINISH_REQUEST','FINISH_REMINDER')
      AND sent_at IS NOT NULL AND message_id IS NOT NULL ON CONFLICT DO NOTHING
  `;
  const kinds=['FINISH_REQUEST','FINISH_REMINDER','ARRIVAL','WORK_PROMPT','ADMIN_ATTENTION'];
  if (reason!=='OPEN_COMPLAINT') kinds.push('WORK_UNABLE','RESCHEDULED');
  await tx.moderationNotice.updateMany({
    where: { orderId, kind: { in: kinds }, sentAt: null, cancelledAt: null },
    data: { cancelledAt: new Date(), lastError: reason, revision: { increment: 1 } },
  });
}

// Both the API and bot hold the same order lock. Only the owner can reach this transition.
export async function completeWork(tx: Tx, id: string, now: Date) {
  if (await tx.complaint.count({where:{orderId:id,status:'OPEN'}})) throw dispute();
  const order = await tx.order.update({
    where: { id, status: 'MATCHED', workStop: null },
    data: { status: 'COMPLETED', completedAt: now, completionMode: 'CLIENT', attention:null, promptAt:null },
    select: { clientId: true, selectedOffer: { select: { master: { select: { userId: true } } } } },
  });
  if (!order.selectedOffer) throw changed();
  await cancelFinishNotices(tx, id, 'ORDER_ALREADY_COMPLETED');
  await queueWork(tx, id, order.selectedOffer.master.userId, 'WORK_DONE');
  await queueWork(tx, id, order.clientId, 'WORK_DONE');
}

const dispute = () => AppError.conflict('Shikoyatni administrator ko‘rib chiqmoqda.', 'OPEN_COMPLAINT');

export async function shareContact(id:string, clientId:string, input:ShareInput) {
  return prisma.$transaction(async tx => {
    const order=await lockWork(tx,id);
    if (clientId!==order.clientId) throw denied();
    if (order.status!=='MATCHED' || order.workStop || !order.selectedOffer ||
        !selected(order,order.selectedOffer.master.userId) || order.shareLocation && order.shareContact) throw changed();
    await tx.order.update({where:{id},data:input});
  });
}

export async function reschedule(id:string, clientId:string, value:string) {
  return prisma.$transaction(async tx => {
    const order=await lockWork(tx,id);
    if (clientId!==order.clientId) throw denied();
    if (order.complaints.length) throw dispute();
    const master=order.selectedOffer?.master.userId;
    const scheduledAt=future(value);
    if (order.status!=='MATCHED' || order.workStop || order.finishRequestedAt || order.objectedAt ||
        !master || !selected(order,master) || order.scheduledAt?.getTime()===+scheduledAt) throw changed();
    const workRevision=order.workRevision+1;
    await cancelFinishNotices(tx,id,'RESCHEDULED');
    await tx.order.update({where:{id},data:{scheduledAt,workRevision,promptAt:new Date(+scheduledAt+3*hour),followUps:0}});
    await queueTimers(tx,id,master,scheduledAt,workRevision);
    for (const recipient of [clientId,master]) await queueWork(tx,id,recipient,'RESCHEDULED',cycle(workRevision));
  });
}

export async function workAction(id: string, actor: string, action: WorkAction) {
  return prisma.$transaction(async tx => applyAction(tx,await lockWork(tx,id),actor,action));
}

async function applyAction(tx: Tx, order: Awaited<ReturnType<typeof lockWork>>, actor:string, action:WorkAction) {
    const id=order.id;
    const byMaster = action === 'REQUEST' || action === 'UNABLE' || action === 'WORKING';
    if (byMaster ? !selected(order, actor) : order.clientId !== actor) throw denied();
    if (order.status !== 'MATCHED' || order.selectedOffer?.status !== 'ACCEPTED') throw changed();
    const master=order.selectedOffer.master.userId;
    const now = new Date();
    if (action === 'RESTART') {
      if (!order.objectedAt && !order.workStop) throw changed();
      if (!order.districtCode) throw AppError.conflict('Eski hudud aniq emas. Hududni tanlab yangi buyurtma yarating.', 'AREA_REQUIRED');
      await tx.order.update({ where: { id }, data: { status: 'CANCELLED', shareContact: false, shareLocation:false, attention:null, promptAt:null } });
      await cancelFinishNotices(tx,id,'ORDER_CANCELLED');
      await queueWork(tx,id,master,'RESTARTED');
      await queueClosed(tx, [id]);
      const requestedAt=order.requestedAt && order.requestedAt > now ? order.requestedAt : null;
      const preferredTime=!requestedAt ? 'NOW' :
        new Date(+requestedAt+5*hour).getUTCDate()===new Date(+now+5*hour).getUTCDate()?'TODAY':'TOMORROW';
      const next = await tx.order.create({
        data: {
          restartedFromId: id, type: 'BROADCAST', maxOffers: 5,
          excludedMasterIds: [...order.excludedMasterIds, order.selectedOffer.masterId],
          clientId: actor, title: order.title, categoryId: order.categoryId, description: order.description,
          preferredTime, requestedAt,
          landmark:order.landmark, district: order.district, address: order.address,
          regionCode: order.regionCode, districtCode: order.districtCode,
          locationLat: order.locationLat, locationLng: order.locationLng,
          createdAt: now, expiresAt: new Date(+now + DEFAULT_TTL_HOURS[preferredTime] * 3600000),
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
    if (order.complaints.length && !['NO_SHOW','UNABLE'].includes(action)) throw dispute();
    const key=cycle(order.workRevision);
    if (action === 'REQUEST') {
      if (order.objectedAt) throw changed();
      if (!order.finishRequestedAt) {
        await cancelFinishNotices(tx,id,'FINISH_REQUESTED');
        await tx.order.update({ where: { id }, data: { finishRequestedAt: now, promptAt:null } });
        await queueWork(tx,id,order.clientId,'FINISH_REQUEST',key);
      }
    } else if (action === 'WORKING') {
      if (order.objectedAt || order.finishRequestedAt || !order.promptAt ||
          order.promptAt > now || order.followUps >= 2) throw changed();
      const promptAt=new Date(+now+3*hour);
      await cancelFinishNotices(tx,id,'STILL_WORKING');
      await tx.order.update({where:{id},data:{promptAt,followUps:{increment:1}}});
      await queueWork(tx,id,master,'WORK_PROMPT',key+':'+(order.followUps+1),promptAt);
    } else if (action === 'CONTINUE') {
      if (!order.objectedAt) throw changed();
      const workRevision=order.workRevision+1;
      await tx.order.update({ where: { id }, data: { continuedAt: now, objectedAt:null, finishRequestedAt:null,
        remindedAt:null, attention:null, workRevision, promptAt:null } });
      await queueWork(tx,id,master,'CONTINUED',cycle(workRevision));
    } else if (action === 'OBJECT') {
      if (order.objectedAt) throw changed();
      await tx.order.update({ where: { id }, data: { objectedAt: now, continuedAt:null, attention:null, promptAt:null } });
      await cancelFinishNotices(tx, id,'CLIENT_OBJECTED');
      await queueWork(tx,id,master,'OBJECTED',key);
    } else {
      await tx.order.update({ where: { id }, data: { workStop: action, shareContact: false, shareLocation:false, attention:null, promptAt:null } });
      await cancelFinishNotices(tx, id,'WORK_STOPPED');
      if (action === 'UNABLE') await queueWork(tx, id, order.clientId, 'WORK_UNABLE');
      else await queueWork(tx,id,master,'NO_SHOW');
    }
    return { id };
}

// Persist each milestone under the parent lock. sentAt is API acceptance, never a read receipt.
export async function processWorkDeadlines(now = new Date()) {
  // Filter by the current cycle before LIMIT so archived cancellations cannot starve new orders.
  const stamp=now.toISOString().slice(0,-1);
  const due=await prisma.$queryRaw<{id:string}[]>`
    SELECT o.id FROM orders o
    WHERE status='MATCHED' AND finish_requested_at IS NOT NULL AND work_stop IS NULL AND objected_at IS NULL
      AND NOT EXISTS(SELECT 1 FROM complaints c WHERE c.order_id=o.id AND c.status='OPEN')
      AND ((reminded_at IS NULL AND finish_requested_at<=${stamp}::timestamp-interval '24 hours')
        OR (attention IS NULL AND (finish_requested_at<=${stamp}::timestamp-interval '48 hours'
          OR EXISTS(SELECT 1 FROM moderation_notices n WHERE n.order_id=o.id AND n.cancelled_at IS NOT NULL
            AND n.kind IN ('FINISH_REQUEST','FINISH_REMINDER')
            AND n.event_key=coalesce(nullif(o.work_revision,0)::text,'')))))
    ORDER BY finish_requested_at LIMIT 100
  `;
  for (const {id} of due) {
    await prisma.$transaction(async tx => {
      const o=await lockWork(tx,id);
      if (o.status!=='MATCHED' || !o.finishRequestedAt || o.objectedAt || o.workStop || o.complaints.length) return;
      const elapsed=+now-+o.finishRequestedAt;
      const key=cycle(o.workRevision);
      const events=await tx.moderationNotice.findMany({
        where:{orderId:id,eventKey:key,kind:{in:['FINISH_REQUEST','FINISH_REMINDER']}},
      });
      const initial=events.find(n=>n.kind==='FINISH_REQUEST');
      if (elapsed>=day && !o.remindedAt) {
        if (elapsed<2*day) await queueWork(tx,id,o.clientId,'FINISH_REMINDER',key);
        await tx.order.update({where:{id},data:{remindedAt:now}});
      }
      if (!o.attention && (elapsed>=2*day || events.some(n=>n.cancelledAt))) {
        const attention=initial?.sentAt && events.every(n=>n.sentAt) ? 'WAITING' : 'DELIVERY';
        await tx.order.update({where:{id},data:{attention}});
        await queueAdmin(tx,id,o.clientId,'ADMIN_ATTENTION',key+':'+attention);
      }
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
    const issue=await tx.complaint.create({ data: {
      orderId, reporterId, reason: input.reason, comment: input.comment || null, createdAt: new Date(),
    }, select: { id: true, status: true } });
    await queueAdmin(tx,orderId,order.clientId,'ADMIN_COMPLAINT',issue.id);
    for (const recipient of [order.clientId,order.selectedOffer.master.userId]) {
      await queueWork(tx,orderId,recipient,'DISPUTE',issue.id);
    }
    if (order.status==='MATCHED') {
      await cancelFinishNotices(tx,orderId,'OPEN_COMPLAINT');
      await tx.order.update({where:{id:orderId},data:{attention:null}});
    }
    return issue;
  });
}

export async function resolveIssue(id:string,resolvedById:string,adminNote:string) {
  await prisma.$transaction(async tx=>{
    const issue=await tx.complaint.findUnique({where:{id}});
    if (!issue) throw changed();
    const o=await lockWork(tx,issue.orderId);
    if (!(await tx.complaint.updateMany({where:{id,status:'OPEN'},
      data:{status:'RESOLVED',resolvedById,resolvedAt:new Date(),adminNote}})).count) throw changed();
    const master=o.selectedOffer?.master.userId;
    if (!master) return;
    for (const recipient of [o.clientId,master]) await queueWork(tx,o.id,recipient,'RESOLVED',id);
    if (o.complaints.length!==1 || o.status!=='MATCHED' || o.workStop || o.objectedAt) return;
    const workRevision=o.workRevision+1;
    // A blocked request stays in history. A distinct cycle invalidates every pre-dispute button.
    await tx.order.update({where:{id:o.id},data:{workRevision,remindedAt:null,
      ...(o.finishRequestedAt && {finishRequestedAt:new Date()})}});
    if (o.finishRequestedAt) await queueWork(tx,o.id,o.clientId,'FINISH_REQUEST',cycle(workRevision));
    else if (o.scheduledAt && o.promptAt) {
      if (+o.scheduledAt-Date.now()>=hour) await queueWork(tx,o.id,master,'ARRIVAL',cycle(workRevision),new Date(+o.scheduledAt-hour));
      if (+o.promptAt+3*hour>Date.now()) await queueWork(tx,o.id,master,'WORK_PROMPT',cycle(workRevision)+':'+o.followUps,o.promptAt);
    }
  });
}

const decisions = {REQUEST:'Ish yakunlanganini bildirasizmi?', UNABLE:'Ishni bajara olmasligingizni bildirasizmi?',
  WORKING:'3 soatdan so‘ng yana eslatilsinmi?', COMPLETE:'Ish to‘liq bajarilganini tasdiqlaysizmi?',
  OBJECT:'Ish hali tugamaganini bildirasizmi?'};

export async function botDecision(updateId:number, chat:string, messageId:number, data:string) {
  const [,id,raw,token]=data.split(':');
  const action=raw as keyof typeof decisions;
  if (!Object.hasOwn(decisions,action)) throw denied();
  return prisma.$transaction(async tx=>{
    const ref=await tx.moderationNotice.findUnique({where:{id},select:{orderId:true}});
    if (!ref?.orderId) throw denied();
    const o=await lockWork(tx,ref.orderId);
    const n=await tx.moderationNotice.findUnique({where:{id}});
    const u=await tx.user.findUnique({where:{telegramId:chat}});
    if (!u?.isActive || !u.phoneVerifiedAt || u.phoneVerificationMethod!=='TELEGRAM_CONTACT' || u.role==='ADMIN' || !n?.sentAt || n.cancelledAt ||
        n.recipientId!==u.id || n.messageId!==messageId || n.chatId!==chat ||
        o.status!=='MATCHED' || o.workStop || o.objectedAt || o.complaints.length ||
        !o.selectedOffer || !selected(o,o.selectedOffer.master.userId)) throw denied();
    const key=cycle(o.workRevision);
    if (action==='COMPLETE' || action==='OBJECT') {
      if (!['FINISH_REQUEST','FINISH_REMINDER'].includes(n.kind) || n.eventKey!==key ||
          !o.finishRequestedAt || u.id!==o.clientId) throw changed();
    } else if (!selected(o,u.id) || n.kind!=='WORK_PROMPT' || n.eventKey!==key+':'+o.followUps ||
         o.finishRequestedAt || !o.promptAt || +o.promptAt>Date.now() || Date.now()-+o.promptAt>=3*hour) throw changed();
    if (!(await tx.telegramUpdate.createMany({data:[{updateId}],skipDuplicates:true})).count) throw changed();
    if (!token) {
      if (n.challengeUntil && +n.challengeUntil>Date.now()) throw changed();
      const nonce=randomBytes(6).toString('hex');
      await tx.moderationNotice.update({where:{id},data:{challenge:action+':'+nonce,challengeUntil:new Date(Date.now()+120000)}});
      return { text:decisions[action], confirm:data+':'+nonce, orderId:o.id };
    }
    if (!n.challengeUntil || +n.challengeUntil<Date.now() || n.challenge!==action+':'+token) throw changed();
    await tx.moderationNotice.update({where:{id},data:{challenge:null,challengeUntil:null}});
    if (action==='COMPLETE') await completeWork(tx,o.id,new Date());
    else await applyAction(tx,o,u.id,action);
    return {text:'Qaroringiz saqlandi.',confirm:null,orderId:o.id};
  });
}
