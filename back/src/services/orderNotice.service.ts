import { ModerationNotice, Prisma } from '@prisma/client';
import { env } from '../config/env';
import { prisma } from '../config/prisma';
import { matchingOpenOrders } from '../utils/orderMatching';
import { sendTelegram, TelegramError } from './telegram.service';

type Tx = Prisma.TransactionClient;

// The order and its audience commit together. No network I/O in a business transaction.
export async function queueNewOrder(tx: Tx, orderId: string) {
  await tx.$executeRaw`
    INSERT INTO moderation_notices (id, order_id, recipient_id, revision, kind, message, next_attempt_at)
    SELECT gen_random_uuid(), m.id, m.user_id, 1, CASE WHEN o.type='DIRECT' THEN 'DIRECT_ORDER' ELSE 'NEW_ORDER' END, '', now() AT TIME ZONE 'UTC'
    FROM (${matchingOpenOrders({ orderId })}) m JOIN orders o ON o.id=m.id
    ON CONFLICT DO NOTHING
  `;
}

export async function queueOfferSummary(tx: Tx, orderId: string, withdrawn = false) {
  // Never overwrite a worker's lease. A change during send leaves the same row due for editing.
  await tx.$executeRaw`
    INSERT INTO moderation_notices (id, order_id, recipient_id, revision, kind, message, next_attempt_at)
    SELECT gen_random_uuid(), o.id, o.client_id, 1, 'OFFERS', '', now() AT TIME ZONE 'UTC'
    FROM orders o JOIN users u ON u.id=o.client_id
    WHERE o.id=${orderId}::uuid AND o.status='OPEN' AND u.telegram_id IS NOT NULL
    ON CONFLICT (order_id, recipient_id, kind) DO UPDATE
      SET revision=moderation_notices.revision + 1, sent_at=NULL, cancelled_at=NULL
  `;
  await tx.moderationNotice.updateMany({
    where: { orderId, kind: 'DIRECT_OPTIONS', cancelledAt: null },
    data: { sentAt: null, revision: { increment: 1 } },
  });
  if (withdrawn) {
    // Resume previously paused recipients when a slot becomes available again.
    await tx.moderationNotice.updateMany({
      where: {
        orderId, kind: 'NEW_ORDER', messageId: null,
        // A worker may have observed five bids but not yet persisted FULL.
        OR: [{ lastError: 'FULL' }, { cancelledAt: null, attempts: { gt: 0 } }],
      },
      data: { cancelledAt: null, lastError: null, revision: { increment: 1 } },
    });
  }
}

// The worker scans once per tick. The unique order/recipient/kind key survives restarts.
export async function queueUnanswered(now: Date) {
  const utc = (ms: number) => new Date(ms).toISOString().slice(0, -1);
  await prisma.$executeRaw`
    INSERT INTO moderation_notices (id, order_id, recipient_id, revision, kind, message, next_attempt_at)
    SELECT gen_random_uuid(), o.id, o.client_id, 1, 'DIRECT_OPTIONS', '', ${utc(+now)}::timestamp
    FROM orders o JOIN users u ON u.id=o.client_id
    WHERE o.type='DIRECT' AND o.status='OPEN' AND o.direct_result IS NULL AND u.telegram_id IS NOT NULL
      AND o.created_at<=${utc(+now-900000)}::timestamp AND o.expires_at>${utc(+now)}::timestamp
      AND NOT EXISTS (SELECT 1 FROM offers f WHERE f.order_id=o.id)
      AND NOT EXISTS (SELECT 1 FROM moderation_notices n WHERE n.order_id=o.id AND n.kind='DIRECT_OPTIONS')
    ON CONFLICT DO NOTHING
  `;
}

export async function queueDirectEnd(tx: Tx, orderId: string, declined: boolean) {
  await tx.moderationNotice.updateMany({
    where: { orderId, kind: { in: ['DIRECT_ORDER','DIRECT_OPTIONS'] }, cancelledAt: null },
    data: { sentAt: null, revision: { increment: 1 } },
  });
  if (declined) {
    await tx.$executeRaw`
      INSERT INTO moderation_notices (id, order_id, recipient_id, revision, kind, message, next_attempt_at)
      SELECT gen_random_uuid(), id, client_id, 1, 'DIRECT_OPTIONS', '', now() AT TIME ZONE 'UTC'
      FROM orders WHERE id=${orderId}::uuid
      ON CONFLICT (order_id, recipient_id, kind) DO UPDATE
        SET revision=moderation_notices.revision+1, sent_at=NULL, cancelled_at=NULL
    `;
  }
}

export async function queueClosed(tx: Tx, orderIds: string[], expired = false) {
  if (!orderIds.length) return;
  await tx.moderationNotice.updateMany({
    where: { orderId: { in: orderIds }, kind: { in: ['NEW_ORDER', 'OFFERS', 'DIRECT_ORDER', 'DIRECT_OPTIONS'] }, cancelledAt: null },
    data: { sentAt: null, revision: { increment: 1 } },
  });
  if (expired) {
    await tx.$executeRaw`
      INSERT INTO moderation_notices (id, order_id, recipient_id, revision, kind, message, next_attempt_at)
      SELECT gen_random_uuid(), o.id, o.client_id, 1, 'EXPIRED', '', now() AT TIME ZONE 'UTC'
      FROM orders o JOIN users u ON u.id=o.client_id
      WHERE o.id = ANY(${orderIds}::uuid[]) AND u.telegram_id IS NOT NULL
      ON CONFLICT DO NOTHING
    `;
  }
}

export async function queueMatch(tx: Tx, orderId: string, clientId: string, masterUserId: string) {
  await queueClosed(tx, [orderId]);
  await tx.moderationNotice.createMany({
    data: [
      { orderId, recipientId: masterUserId, revision: 1, nextAttemptAt: new Date(), kind: 'ACCEPTED', message: '' },
      { orderId, recipientId: clientId, revision: 1, nextAttemptAt: new Date(), kind: 'FOUND', message: '' },
    ],
    skipDuplicates: true,
  });
}

const time = { NOW: 'Hozir kerak', TODAY: 'Bugun kerak', TOMORROW: 'Ertaga kerak' };
const price = (value: number) => value.toLocaleString('en-US', { maximumFractionDigits: 2 }).replace(/,/g, ' ');
// Plain text only. Keep user fields on one line and out of URLs or Telegram markup.
const plain = (value: string) => value.replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069<>]/g, ' ')
  .replace(/[-+]?\d{1,3}[.,]\d+[,;\s]+[-+]?\d{1,3}[.,]\d+/g, '…')
  .replace(/(?:https?:\/\/|www\.|t\.me\/)\S+|\+?(?:\d[ .()-]*){7,}/gi, '…').replace(/\s+/g, ' ').trim();

function button(orderId: string, text: string, action?: string) {
  const url = new URL(env.WEBAPP_URL);
  if (url.protocol !== 'https:' && !(env.NODE_ENV === 'test' && url.hostname === '127.0.0.1')) throw Error();
  url.searchParams.delete('moderation');
  url.searchParams.set('orderId', orderId);
  if (action) url.searchParams.set('directAction', action);
  return { inline_keyboard: [[{ text, web_app: { url: url.href } }]] };
}

export async function queueWork(tx: Tx, orderId: string, recipientId: string,
  kind: 'FINISH_REQUEST' | 'FINISH_REMINDER' | 'WORK_UNABLE' | 'WORK_DONE') {
  await tx.moderationNotice.createMany({
    data: [{ orderId, recipientId, kind, message: '', revision: 1, nextAttemptAt: new Date() }],
    skipDuplicates: true,
  });
}

export type Delivery = { chatId: string; messageId: number } | 'SKIP' | 'FULL';

export async function deliverOrderNotice(item: ModerationNotice): Promise<Delivery> {
  const { orderId, recipientId, kind } = item;
  if (!orderId || !recipientId) return 'SKIP';
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    select: {
      workStop: true, finishRequestedAt: true, objectedAt: true, completionMode: true,
      complaints: { where: { status: 'OPEN' }, take: 1, select: { id: true } },
      type: true, directResult: true, clientId: true, status: true, expiresAt: true, title: true, district: true, area: { select: { region: { select: { name: true } } } }, preferredTime: true,
      category: { select: { name: true, slug: true } }, images: true, maxOffers: true,
      offers: { where: { status: 'PENDING' }, select: { proposedPrice: true } },
      selectedOffer: { select: {
        status: true, proposedPrice: true, estimatedArrival: true,
        master: { select: { userId: true, verificationStatus: true, ratingAvg: true,
          user: { select: { fullName: true, isActive: true } } } },
      } },
    },
  });
  if (!order) return 'SKIP';
  const closed = order.status !== 'OPEN' || order.expiresAt <= new Date();
  const direct = order.type === 'DIRECT';
  const obsolete = (kind === 'DIRECT_ORDER' && (!direct || order.directResult)) ||
    (kind === 'DIRECT_OPTIONS' && (!direct || order.offers.length > 0));
  if (obsolete || (closed && ['NEW_ORDER', 'OFFERS', 'DIRECT_ORDER', 'DIRECT_OPTIONS'].includes(kind))) {
    if (!item.chatId || !item.messageId) return 'SKIP';
    try {
      await sendTelegram(item.chatId, { text: !closed && kind === 'DIRECT_OPTIONS' && direct ? 'Usta javob berdi.' :
        !closed && obsolete ? 'Shaxsiy so‘rov yakunlandi.' : '🔒 Buyurtma yopildi.', reply_markup: { inline_keyboard: [] } }, item.messageId);
    } catch (error) {
      if (error instanceof TelegramError && error.uneditable) return 'SKIP';
      throw error;
    }
    return { chatId: item.chatId, messageId: item.messageId };
  }

  const user = await prisma.user.findUnique({ where: { id: recipientId }, select: { telegramId: true, isActive: true } });
  const chatId = user?.telegramId;
  if (!chatId || !user?.isActive || (item.chatId && chatId !== item.chatId)) return 'SKIP';
  const service = (order.category.slug === 'elektrik' ? '⚡ ' : '🔧 ') + plain(order.category.name);
  const problem = '❗ ' + plain(order.title);
  const count = order.offers.length;
  let text: string;
  let label: string;
  if (kind === 'FINISH_REQUEST' || kind === 'FINISH_REMINDER') {
    if (recipientId !== order.clientId || order.status !== 'MATCHED' || !order.finishRequestedAt ||
        order.objectedAt || order.workStop || order.complaints.length) return 'SKIP';
    text = kind === 'FINISH_REQUEST'
      ? 'Usta ishni yakunlaganini bildirdi. Iltimos, buyurtmani tekshiring. 48 soat ichida e’tiroz bildirmasangiz, buyurtma avtomatik yakunlanadi.'
      : 'Eslatma. Usta ishni yakunlaganini bildirdi. So‘rovdan 48 soat o‘tgach e’tiroz yoki ochiq shikoyat bo‘lmasa, buyurtma avtomatik yakunlanadi.';
    label = 'Buyurtmani ko‘rish';
  } else if (kind === 'WORK_UNABLE') {
    if (recipientId !== order.clientId || order.status !== 'MATCHED' || order.workStop !== 'UNABLE') return 'SKIP';
    text = 'Usta ishni bajara olmasligini bildirdi. Boshqa usta qidirishingiz, buyurtmani bekor qilishingiz yoki shikoyat yuborishingiz mumkin.';
    label = 'Buyurtmani ko‘rish';
  } else if (kind === 'WORK_DONE') {
    if (order.status !== 'COMPLETED' || (recipientId !== order.selectedOffer?.master.userId &&
        !(order.completionMode === 'AUTO' && recipientId === order.clientId))) return 'SKIP';
    text = order.completionMode === 'AUTO' ? 'Buyurtma avtomatik yakunlandi.' : 'Mijoz ish bajarilganini tasdiqladi. Buyurtma yakunlandi.';
    if (recipientId === order.clientId) text += ' Ustani baholashingiz mumkin.';
    label = 'Buyurtmani ko‘rish';
  } else if (kind === 'DIRECT_OPTIONS') {
    if (recipientId !== order.clientId) return 'SKIP';
    const reason = order.directResult === 'MASTER_DECLINED' ? 'Usta so‘rovni rad etdi.' :
      order.directResult === 'CLIENT_DECLINED' ? 'Taklifni rad etdingiz.' :
      order.directResult === 'WITHDRAWN' ? 'Usta taklifini qaytarib oldi.' : 'Usta hozircha javob bermadi.';
    const inline_keyboard = [['Boshqa ustalarni qidirish','BROADCAST'],
      ...(!order.directResult ? [['Kutish','WAIT']] : []), ['Bekor qilish','CANCEL']]
      .map(([title, action]) => button(orderId, title, action).inline_keyboard[0]);
    const messageId = await sendTelegram(chatId, {
      text: reason + '\nBoshqa ustalarni ham qidiramizmi?', reply_markup: { inline_keyboard },
    }, item.messageId);
    if (!messageId) throw Error('Xabar identifikatori yo‘q.');
    return { chatId, messageId };
  } else if (kind === 'NEW_ORDER' || kind === 'DIRECT_ORDER') {
    if (item.messageId) return { chatId, messageId: item.messageId };
    // Recheck the live cap in the same snapshot as eligibility, immediately before sending.
    const [match] = await prisma.$queryRaw<{ km: number | null; bids: number; offered: boolean }[]>`
      SELECT m.km, count(f.id)::int AS bids, bool_or(p.user_id = m.user_id) AS offered
      FROM (${matchingOpenOrders({ userId: recipientId, orderId })}) m
      LEFT JOIN offers f ON f.order_id=m.id AND f.status='PENDING'
      LEFT JOIN master_profiles p ON p.id=f.master_id
      GROUP BY m.km
    `;
    if (!match || match.offered) return 'SKIP';
    if (match.bids >= order.maxOffers) return 'FULL';
    const area = plain(order.district);
    text = [direct ? '📩 Sizga shaxsiy buyurtma keldi!' : '🔔 Yangi buyurtma!', '', service, problem,
      '📍 ' + (order.area ? order.area.region.name + ', ' : '') + area,
      ...(match.km === null ? [] : ['📏 Taxminan ' + String(Math.round(match.km * 10) / 10).replace('.', ',') + ' km']),
      '⏰ ' + time[order.preferredTime],
      ...(direct ? ['', 'Mijoz aynan sizni tanladi.'] : order.images.length ? ['📷 ' + order.images.length + ' ta rasm mavjud'] : []),
    ].join('\n');
    label = direct ? 'Buyurtmani ko‘rish' : '👀 Ko‘rish va taklif yuborish';
  } else if (kind === 'OFFERS') {
    if (recipientId !== order.clientId || (!count && !item.messageId)) return 'SKIP';
    const prices = order.offers.map(o => Number(o.proposedPrice));
    const range = count === 1 ? price(prices[0]) : price(Math.min(...prices)) + ' – ' + price(Math.max(...prices));
    const heading = count === 0 ? (order.directResult === 'CLIENT_DECLINED' ? 'Taklif rad etildi.' : 'Faol takliflar yo‘q.') : count === 1 ? 'Sizga yangi taklif keldi!' : 'Sizga takliflar keldi!';
    text = ['💰 ' + heading, '', service, problem, '', '👨‍🔧 Takliflar: ' + count + '/' + order.maxOffers,
      ...(count ? ['💵 Narx: ' + range + ' so‘m'] : [])].join('\n');
    label = 'Takliflarni ko‘rish';
  } else if (kind === 'EXPIRED') {
    if (order.status !== 'EXPIRED' || recipientId !== order.clientId) return 'SKIP';
    text = '⌛ E’loningiz muddati tugadi.\n\n' + service + '\n' + problem;
    label = 'Buyurtmani ko‘rish';
  } else {
    const offer = order.selectedOffer;
    if (order.status !== 'MATCHED' || order.workStop || !offer || offer.status !== 'ACCEPTED' ||
        !offer.master.user.isActive || offer.master.verificationStatus !== 'APPROVED') return 'SKIP';
    const amount = '💰 ' + price(Number(offer.proposedPrice)) + ' so‘m';
    if (kind === 'ACCEPTED' && recipientId === offer.master.userId) {
      text = ['🎉 Taklifingiz qabul qilindi!', '', service, amount].join('\n');
      label = '📋 Buyurtmani ochish';
    } else if (kind === 'FOUND' && recipientId === order.clientId) {
      text = ['✅ Usta topildi!', '', '👨‍🔧 ' + plain(offer.master.user.fullName),
        '⭐ ' + Number(offer.master.ratingAvg).toFixed(1), amount, '🚗 Kelish vaqti: ' + plain(offer.estimatedArrival)].join('\n');
      label = '📋 Buyurtmani ko‘rish';
    } else return 'SKIP';
  }
  const messageId = await sendTelegram(chatId, { text, reply_markup: button(orderId, label) }, item.messageId);
  if (!messageId) throw Error('Telegram xabar identifikatori yo‘q.');
  return { chatId, messageId };
}
