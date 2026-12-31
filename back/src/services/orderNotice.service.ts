import { ModerationNotice, Prisma } from '@prisma/client';
import { env } from '../config/env';
import { prisma } from '../config/prisma';
import { matchingOpenOrders } from '../utils/orderMatching';
import { appointmentText, hour } from '../utils/appointment';
import { sendTelegram, TelegramError, webAppUrl } from './telegram.service';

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
    ON CONFLICT (order_id, recipient_id, kind, event_key) DO UPDATE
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
      ON CONFLICT (order_id, recipient_id, kind, event_key) DO UPDATE
        SET revision=moderation_notices.revision+1, sent_at=NULL, cancelled_at=NULL
    `;
  }
}

export async function queueClosed(tx: Tx, orderIds: string[], expired = false) {
  if (!orderIds.length) return;
  // Match already transitioned its losers. Only pending bids at cancel/expiry qualify.
  await tx.$executeRaw`
    WITH closed AS (
      UPDATE offers SET status='REJECTED' WHERE order_id=ANY(${orderIds}::uuid[]) AND status='PENDING'
      RETURNING order_id,master_id
    )
    INSERT INTO moderation_notices(id,order_id,recipient_id,revision,kind,message,next_attempt_at)
    SELECT gen_random_uuid(),c.order_id,m.user_id,1,${expired?'BID_EXPIRED':'BID_CANCELLED'},'',now() AT TIME ZONE 'UTC'
    FROM closed c JOIN master_profiles m ON m.id=c.master_id ON CONFLICT DO NOTHING
  `;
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
  const url = webAppUrl();
  url.searchParams.delete('moderation');
  url.searchParams.set('orderId', orderId);
  if (action) url.searchParams.set('directAction', action);
  return { inline_keyboard: [[{ text, web_app: { url: url.href } }]] };
}

export const cycle = (revision: number) => revision ? String(revision) : '';
export async function queueWork(tx: Tx, orderId: string, recipientId: string,
  kind: string, eventKey = '', nextAttemptAt = new Date(), message = '') {
  await tx.moderationNotice.createMany({
    data: [{ orderId, recipientId, kind, message, revision: 1, nextAttemptAt, eventKey }],
    skipDuplicates: true,
  });
}

export async function queueTimers(tx: Tx, id: string, master: string, date: Date, revision: number) {
  const key = cycle(revision);
  if (+date - Date.now() >= hour) {
    await queueWork(tx,id,master,'ARRIVAL',key,new Date(+date-hour));
  }
  await queueWork(tx,id,master,'WORK_PROMPT',key+':0',new Date(+date+3*hour));
}

// Reserve a real recipient FK even if the configured administrator is currently unlinked.
// ADMIN_* delivery always verifies the configured private admin chat, never the fallback.
export async function queueAdmin(tx: Tx, id: string, fallback: string, kind: string, key: string) {
  const admin = env.TELEGRAM_ADMIN_CHAT_ID && await tx.user.findUnique({
    where:{telegramId:env.TELEGRAM_ADMIN_CHAT_ID},select:{id:true, role:true},
  });
  await queueWork(tx,id,admin && admin.role==='ADMIN' ? admin.id : fallback,kind,key);
}

export type Delivery = { chatId: string; messageId: number } | string;

export async function deliverOrderNotice(item: ModerationNotice, now: Date): Promise<Delivery> {
  const { orderId, recipientId, kind } = item;
  if (!env.TELEGRAM_BOT_TOKEN) throw new TelegramError(0,undefined,false,'CONFIG_MISSING');
  if (!orderId || !recipientId) return 'STALE_EVENT';
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    select: {
      continuedAt:true, workRevision:true, followUps:true, promptAt:true, attention:true, scheduledAt:true, requestedAt:true,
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
  if (!order) return 'STALE_EVENT';
  const closed = order.status !== 'OPEN' || order.expiresAt <= now;
  const direct = order.type === 'DIRECT';
  const obsolete = (kind === 'DIRECT_ORDER' && (!direct || order.directResult)) ||
    (kind === 'DIRECT_OPTIONS' && (!direct || order.offers.length > 0));
  if (obsolete || (closed && ['NEW_ORDER', 'OFFERS', 'DIRECT_ORDER', 'DIRECT_OPTIONS'].includes(kind))) {
    if (!item.chatId || !item.messageId) return order.status==='CANCELLED' ? 'ORDER_CANCELLED' :
      order.status==='EXPIRED' ? 'ORDER_EXPIRED' : 'STALE_EVENT';
    try {
      await sendTelegram(item.chatId, { text: !closed && kind === 'DIRECT_OPTIONS' && direct ? 'Usta javob berdi.' :
        !closed && obsolete ? 'Shaxsiy so‘rov yakunlandi.' : '🔒 Buyurtma yopildi.', reply_markup: { inline_keyboard: [] } }, item.messageId);
    } catch (error) {
      if (error instanceof TelegramError && error.uneditable) return 'MESSAGE_UNEDITABLE';
      throw error;
    }
    return { chatId: item.chatId, messageId: item.messageId };
  }

  const admin = kind==='ADMIN_COMPLAINT' || kind==='ADMIN_ATTENTION';
  const user = admin ? env.TELEGRAM_ADMIN_CHAT_ID && await prisma.user.findFirst({
    where:{role:'ADMIN',isActive:true,telegramId:env.TELEGRAM_ADMIN_CHAT_ID,phoneVerifiedAt:{not:null},
      phoneVerificationMethod:'TELEGRAM_CONTACT'},select:{telegramId:true,isActive:true},
  }) : await prisma.user.findUnique({where:{id:recipientId},select:{telegramId:true,isActive:true}});
  if (admin && !user) throw new TelegramError(0,undefined,false,'CONFIG_MISSING');
  if (!user || !user.isActive) return recipientId===order.clientId?'CLIENT_INACTIVE':'RECIPIENT_INACTIVE';
  const chatId=user.telegramId;
  if (!chatId) return 'TELEGRAM_NOT_LINKED';
  if (item.chatId && chatId!==item.chatId) return 'CHAT_CHANGED';
  const service = (order.category.slug === 'elektrik' ? '⚡ ' : '🔧 ') + plain(order.category.name);
  const problem = '❗ ' + plain(order.title);
  const count = order.offers.length;
  let text: string;
  let label: string;
  const offer = order.selectedOffer;
  const masterId = offer?.master.userId;
  const scheduled = order.scheduledAt;
  const when = scheduled ? '🗓 ' + appointmentText(scheduled) : '';
  const amount = offer ? '💰 ' + price(Number(offer.proposedPrice)) + ' so‘m' : '';
  const blocked = order.status === 'CANCELLED' ? 'ORDER_CANCELLED' :
    order.status === 'COMPLETED' ? 'ORDER_ALREADY_COMPLETED' :
    order.status !== 'MATCHED' || !offer || offer.status !== 'ACCEPTED' ? 'STALE_EVENT' :
    order.workStop ? 'WORK_STOPPED' : order.complaints.length ? 'OPEN_COMPLAINT' :
    order.objectedAt ? 'CLIENT_OBJECTED' : null;
  const key = cycle(order.workRevision);
  const actor = recipientId === order.clientId || recipientId === masterId;
  const masterEligible = offer?.master.user.isActive && offer.master.verificationStatus === 'APPROVED';
  const send = async (text: string, reply_markup: unknown) => {
    const messageId = await sendTelegram(chatId, {text, reply_markup}, item.messageId);
    if (!messageId) throw Error();
    return {chatId,messageId};
  };
  if (kind==='RETIRE') {
    const prior=await prisma.moderationNotice.findFirst({where:{
      id:item.eventKey,recipientId,orderId,chatId,sentAt:{not:null},
      kind:{in:['WORK_PROMPT','FINISH_REQUEST','FINISH_REMINDER']},
    }});
    if (!prior?.messageId) return 'STALE_EVENT';
    await sendTelegram(chatId,{text:'Bu so‘rov yakunlangan. Joriy holatni buyurtmada tekshiring.',
      reply_markup:button(orderId,'Buyurtmani ochish')},prior.messageId);
    return {chatId,messageId:prior.messageId};
  }
  const action = (text:string, code:string) => [{text,callback_data:'w:'+item.id+':'+code}];
  if (['FINISH_REQUEST','FINISH_REMINDER','ARRIVAL','WORK_PROMPT','RESCHEDULED'].includes(kind)) {
    if (blocked && !(blocked==='OPEN_COMPLAINT' && kind==='RESCHEDULED')) return blocked;
    if (!masterEligible) return 'MASTER_INACTIVE';
    if (kind === 'WORK_PROMPT') {
      if (recipientId !== masterId || order.finishRequestedAt || !scheduled ||
          item.eventKey !== key+':'+order.followUps || !order.promptAt ||
          now < order.promptAt || +now - +order.promptAt >= 3*hour) return 'STALE_EVENT';
      return send(['🛠 ISHNI YAKUNLADINGIZMI?',service,when,'Buyurtma holatini yangilang.'].join('\n'), {
        inline_keyboard:[action('✅ Ha, ishni yakunladim','REQUEST'),
          ...(order.followUps < 2 ? [action('⏳ Hali ishlayapman','WORKING')] : []),
          action('❌ Ishni bajara olmayman','UNABLE'), ...button(orderId,'Buyurtmani ochish').inline_keyboard],
      });
    }
    if (item.eventKey !== key) return 'STALE_EVENT';
    if (kind === 'ARRIVAL' || kind === 'RESCHEDULED') {
      if (!scheduled || now >= scheduled || !actor || order.finishRequestedAt) return 'STALE_EVENT';
      if (kind === 'ARRIVAL' && (recipientId !== masterId || +scheduled-+now > hour)) return 'STALE_EVENT';
      text = [kind === 'ARRIVAL' ? '⏰ BUYURTMA HAQIDA ESLATMA' : '🗓 Kelish vaqti o‘zgardi.',
        when, service, amount, '📍 ' + (order.area?.region.name ?? '') + ' ' + plain(order.district)].join('\n');
      label = 'Buyurtmani ko‘rish';
    } else {
      if (recipientId !== order.clientId || !order.finishRequestedAt ||
          +now - +order.finishRequestedAt >= 48*hour) return 'STALE_EVENT';
      return send([kind==='FINISH_REQUEST' ? '✅ USTA ISHNI YAKUNLAGANINI BILDIRDI' : 'Eslatma. Ish yakunlandimi?',
        '👤 Usta: '+plain(offer!.master.user.fullName), service, amount, 'Ish to‘liq bajarilganini tasdiqlaysizmi?'].join('\n'), {
        inline_keyboard:[action('✅ Ha, tasdiqlayman','COMPLETE'), action('⏳ Ish hali tugamadi','OBJECT'),
          ...button(orderId,'⚠️ Shikoyat qilish','REPORT').inline_keyboard,
          ...button(orderId,'Buyurtmani ko‘rish').inline_keyboard],
      });
    }
  } else if (['ADMIN_COMPLAINT','DISPUTE','RESOLVED'].includes(kind)) {
    const issue = await prisma.complaint.findFirst({where:{id:item.eventKey,orderId}});
    if (!issue || (kind==='RESOLVED') !== (issue.status==='RESOLVED')) return 'STALE_EVENT';
    if (kind === 'ADMIN_COMPLAINT') {
      const url=webAppUrl();
      url.searchParams.set('complaint',issue.id);
      const reasons = {NO_SHOW:'Usta kelmadi',QUALITY:'Ish sifati',PRICE:'Narx',CLIENT_ISSUE:'Mijoz bilan muammo',CONDUCT:'Muomala',OTHER:'Boshqa'};
      return send(['🚨 YANGI SHIKOYAT','Buyurtma № '+orderId,issue.reporterId===order.clientId?'Mijoz':'Usta',
        service,reasons[issue.reason],appointmentText(issue.createdAt)].join('\n'),
        {inline_keyboard:[[{text:'🔍 Shikoyatni ko‘rish',web_app:{url:url.href}}]]});
    }
    if (!actor) return 'STALE_EVENT';
    text = kind==='RESOLVED' ? 'Shikoyat ko‘rib chiqildi. Natija: '+plain(issue.adminNote ?? 'Hal qilindi.') :
      '⚠️ Ushbu buyurtma bo‘yicha shikoyat mavjud. Administrator masalani ko‘rib chiqmoqda. Yakunlash vaqtincha to‘xtatildi.';
    label='Buyurtmani ko‘rish';
  } else if (kind === 'ADMIN_ATTENTION') {
    if (blocked || !order.attention || item.eventKey !== key+':'+order.attention) return blocked ?? 'STALE_EVENT';
    text = '⚠️ Buyurtma № '+orderId+'\n'+(order.attention==='DELIVERY' ?
      'Tasdiqlash xabari yetkazilmadi. Telegram aloqasini tekshiring.' : '48 soat o‘tdi. Mijoz qarori kutilmoqda.');
    label='Buyurtmani ko‘rish';
  } else if (['NOT_SELECTED','BID_EXPIRED','BID_CANCELLED','DIRECT_REJECTED'].includes(kind)) {
    if (!await prisma.offer.findFirst({where:{orderId,status:'REJECTED',master:{userId:recipientId}}})) return 'STALE_EVENT';
    const url=webAppUrl();
    url.searchParams.set('moderation','dashboard');
    return send(kind==='NOT_SELECTED' ? 'ℹ️ Mijoz ushbu buyurtma uchun boshqa ustani tanladi. Yangi buyurtmalarni kuzatishda davom etishingiz mumkin.'
      : kind==='BID_EXPIRED' ? '⌛ Taklif bergan buyurtmangiz muddati tugadi.' :
        kind==='DIRECT_REJECTED' ? 'Mijoz shaxsiy taklifingizni qabul qilmadi.' : 'Mijoz buyurtmani bekor qildi.',
      {inline_keyboard:[[{text:'🔍 Yangi buyurtmalar',web_app:{url:url.href}}]]});
  } else if (['OBJECTED','NO_SHOW','RESTARTED','CANCELLED','CONTINUED'].includes(kind)) {
    if (recipientId !== masterId) return 'STALE_EVENT';
    if ((kind==='OBJECTED' || kind==='CONTINUED') && (item.eventKey!==key || order.status!=='MATCHED' ||
      order.workStop || (kind==='OBJECTED' ? !order.objectedAt : !order.continuedAt || order.finishRequestedAt))) return 'STALE_EVENT';
    text = kind==='OBJECTED' ? '⏳ Mijoz ish hali tugamaganini bildirdi. Ishni davom ettirishingiz yoki mijoz bilan bog‘lanishingiz mumkin.'
      : kind==='NO_SHOW' ? 'Mijoz usta kelmaganini bildirdi.' : kind==='RESTARTED' ? 'Mijoz boshqa usta qidirishni boshladi.'
      : kind==='CONTINUED' ? 'Mijoz ishni davom ettirishni tasdiqladi.' : 'Mijoz buyurtmani bekor qildi.';
    label='Buyurtmani ko‘rish';
  } else if (kind === 'WORK_UNABLE') {
    if (recipientId !== order.clientId || order.status !== 'MATCHED' || order.workStop !== 'UNABLE') return 'STALE_EVENT';
    text = 'Usta ishni bajara olmasligini bildirdi. Boshqa usta qidirishingiz, buyurtmani bekor qilishingiz yoki shikoyat yuborishingiz mumkin.';
    label = 'Buyurtmani ko‘rish';
  } else if (kind === 'WORK_DONE') {
    if (order.status !== 'COMPLETED' || !actor) return 'STALE_EVENT';
    text = recipientId === order.clientId ? 'Buyurtma yakunlandi. Ustani baholang.' :
      'Mijoz ish bajarilganini tasdiqladi. Buyurtma yakunlandi.';
    label = recipientId === order.clientId ? 'Baholash' : 'Buyurtmani ko‘rish';
  } else if (kind === 'DIRECT_OPTIONS') {
    if (recipientId !== order.clientId) return 'STALE_EVENT';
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
    if (!match) return 'NOT_ELIGIBLE';
    if (match.offered) return 'ALREADY_OFFERED';
    if (match.bids >= order.maxOffers) return 'FULL';
    const area = plain(order.district);
    text = [direct ? '📩 Sizga shaxsiy buyurtma keldi!' : '🔔 Yangi buyurtma!', '', service, problem,
      '📍 ' + (order.area ? order.area.region.name + ', ' : '') + area,
      ...(match.km === null ? [] : ['📏 Taxminan ' + String(Math.round(match.km * 10) / 10).replace('.', ',') + ' km']),
      '⏰ ' + (order.requestedAt ? appointmentText(order.requestedAt) : time[order.preferredTime]),
      ...(direct ? ['', 'Mijoz aynan sizni tanladi.'] : order.images.length ? ['📷 ' + order.images.length + ' ta rasm mavjud'] : []),
    ].join('\n');
    label = direct ? 'Buyurtmani ko‘rish' : '👀 Ko‘rish va taklif yuborish';
  } else if (kind === 'OFFERS') {
    if (recipientId !== order.clientId || (!count && !item.messageId)) return 'STALE_EVENT';
    const prices = order.offers.map(o => Number(o.proposedPrice));
    const range = count === 1 ? price(prices[0]) : price(Math.min(...prices)) + ' – ' + price(Math.max(...prices));
    const heading = count === 0 ? (order.directResult === 'CLIENT_DECLINED' ? 'Taklif rad etildi.' : 'Faol takliflar yo‘q.') : count === 1 ? 'Sizga yangi taklif keldi!' : 'Sizga takliflar keldi!';
    text = ['💰 ' + heading, '', service, problem, '', '👨‍🔧 Takliflar: ' + count + '/' + order.maxOffers,
      ...(count ? ['💵 Narx: ' + range + ' so‘m'] : [])].join('\n');
    label = 'Takliflarni ko‘rish';
  } else if (kind === 'EXPIRED') {
    if (order.status !== 'EXPIRED' || recipientId !== order.clientId) return 'STALE_EVENT';
    text = '⌛ E’loningiz muddati tugadi.\n\n' + service + '\n' + problem;
    label = 'Buyurtmani ko‘rish';
  } else {
    const offer = order.selectedOffer;
    if (order.status !== 'MATCHED' || order.workStop || !offer || offer.status !== 'ACCEPTED' ||
        !offer.master.user.isActive || offer.master.verificationStatus !== 'APPROVED') return 'STALE_EVENT';
    const amount = '💰 ' + price(Number(offer.proposedPrice)) + ' so‘m';
    if (kind === 'ACCEPTED' && recipientId === offer.master.userId) {
      text = ['🎉 Taklifingiz qabul qilindi!', '', service, amount, when].join('\n');
      label = '📋 Buyurtmani ochish';
    } else if (kind === 'FOUND' && recipientId === order.clientId) {
      text = ['✅ Usta topildi!', '', '👨‍🔧 ' + plain(offer.master.user.fullName),
        '⭐ ' + Number(offer.master.ratingAvg).toFixed(1), amount, when || '🚗 Kelish vaqti: ' + plain(offer.estimatedArrival)].join('\n');
      label = '📋 Buyurtmani ko‘rish';
    } else return 'STALE_EVENT';
  }
  const messageId = await sendTelegram(chatId, { text, reply_markup: button(orderId, label) }, item.messageId);
  if (!messageId) throw Error('Telegram xabar identifikatori yo‘q.');
  return { chatId, messageId };
}
