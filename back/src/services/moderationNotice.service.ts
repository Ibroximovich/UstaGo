import { ModerationNotice, Prisma } from '@prisma/client';
import { prisma } from '../config/prisma';
import { env } from '../config/env';
import { sendTelegram, TelegramError } from './telegram.service';
import { queueUnanswered, deliverOrderNotice, type Delivery } from './orderNotice.service';

export const reviewWindow = 48 * 60 * 60 * 1000;
const submitted = '✅ Arizangiz muvaffaqiyatli yuborildi!\n\nMa’lumotlaringiz administrator tomonidan tekshirilmoqda.\n\n⏳ Tekshiruv jarayoni 24 soatdan 48 soatgacha davom etadi.\n\nNatija haqida sizga Telegram orqali xabar beramiz.\n\nTekshiruv davomida platformadan mijoz sifatida foydalanishingiz mumkin.';
const messages = {
  SUBMITTED: submitted,
  RESUBMITTED: submitted,
  APPROVED: '🎉 Tabriklaymiz! Profilingiz tasdiqlandi.\n\nEndi UstaTop orqali buyurtmalar olishingiz va mijozlarga o‘z xizmatlaringizni taklif qilishingiz mumkin.\n\nIshni boshlash uchun «Bo‘shman» holatini yoqing.',
  REJECTED: '❌ Arizangiz rad etildi.',
  BLOCKED: 'Usta profilingiz bloklandi.',
  UNBLOCKED: 'Usta profilingiz blokdan chiqarildi va qayta tekshiruvga yuborildi. Tekshiruv 24–48 soat davom etadi.',
};

export async function enqueueNotice(tx: Prisma.TransactionClient, profile: { id: string; revision: number },
  kind: keyof typeof messages, reason?: string | null) {
  let message = messages[kind];
  if (kind === 'REJECTED' || kind === 'BLOCKED') message += '\n\nSabab: ' + reason;
  if (kind === 'REJECTED') message += '\n\nProfilingizdagi kamchiliklarni tuzatib, qayta tasdiqlashga yuborishingiz mumkin.';
  const event = { profileId: profile.id, revision: profile.revision, nextAttemptAt: new Date() };
  await tx.moderationNotice.createMany({ data: [
    { ...event, kind, message },
    ...(['SUBMITTED','RESUBMITTED'].includes(kind) ? [{ ...event, kind: 'ADMIN_APPLICATION', message: kind }] : []),
  ], skipDuplicates: true });
}

// Explicit maintenance task only. Same unique key as a live submission.
export function queuePendingApplications() {
  return prisma.$executeRaw`
    INSERT INTO moderation_notices (id,profile_id,revision,kind,message,next_attempt_at)
    SELECT gen_random_uuid(),p.id,p.revision,'ADMIN_APPLICATION',
      CASE WHEN EXISTS (SELECT 1 FROM moderation_notices n WHERE n.profile_id=p.id
         AND n.revision=p.revision AND n.kind='RESUBMITTED') THEN 'RESUBMITTED' ELSE 'SUBMITTED' END,
      now() AT TIME ZONE 'UTC'
    FROM master_profiles p WHERE p.verification_status='PENDING'
    ON CONFLICT (profile_id,revision,kind) DO NOTHING
  `;
}

async function reminders(now: Date) {
  // The unique event key also guards simultaneous schedulers and restarts.
  // Compare the UTC timestamp columns without a PostgreSQL session time-zone conversion.
  const timestamp = (date: Date) => date.toISOString().slice(0, -1);
  await prisma.$executeRaw`
    INSERT INTO moderation_notices (id, profile_id, revision, kind, message, next_attempt_at)
    SELECT gen_random_uuid(), p.id, p.revision, 'OVERDUE',
           '⏳ ' || u.full_name || ' arizasi 48 soatdan ortiq kutmoqda. Admin panelida arizani ko‘rib chiqing.', ${timestamp(now)}::timestamp
    FROM master_profiles p JOIN users u ON u.id=p.user_id
    WHERE p.verification_status = 'PENDING' AND p.submitted_at < ${timestamp(new Date(now.getTime()-reviewWindow))}::timestamp
      AND NOT EXISTS (SELECT 1 FROM moderation_notices n WHERE n.profile_id=p.id
                      AND n.revision=p.revision AND n.kind='OVERDUE')
    ON CONFLICT DO NOTHING
  `;
}

function action(kind: string) {
  const [label, target] = kind === 'APPROVED' ? ['🛠 Usta kabinetiga o‘tish', 'dashboard']
    : kind === 'REJECTED' ? ['Profilni tahrirlash', 'profile'] : ['👤 Mijoz rejimiga o‘tish', 'client'];
  const url = new URL(env.WEBAPP_URL);
  if (url.protocol !== 'https:' && !(env.NODE_ENV === 'test' && url.hostname === '127.0.0.1')) throw Error();
  url.searchParams.set('moderation', target);
  return { inline_keyboard: [[{ text: label, web_app: { url: url.href } }]] };
}

const localTime = new Intl.DateTimeFormat('uz-UZ', { timeZone: 'Asia/Tashkent', dateStyle: 'short', timeStyle: 'short' });
const line = (s: string) => s.replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g,' ').trim();

async function verifiedAdminChat() {
  const chat = env.TELEGRAM_ADMIN_CHAT_ID;
  // Application details may only go to the linked administrator's private chat.
  if (!chat || !env.TELEGRAM_BOT_TOKEN || !await prisma.user.findFirst({
    where: { role: 'ADMIN', isActive: true, telegramId: chat, phoneVerifiedAt: { not: null },
      phoneVerificationMethod: 'TELEGRAM_CONTACT' }, select: { id: true },
  })) throw Error('CONFIG_OR_CHAT_MISSING');
  return chat;
}

async function deliverModeration(item: ModerationNotice, now: Date): Promise<Delivery | void> {
  if (!item.profileId) return 'SKIP';
  if (item.kind === 'ADMIN_APPLICATION') {
    const p = await prisma.masterProfile.findUnique({
      where: { id: item.profileId },
      select: { revision: true, verificationStatus: true, submittedAt: true, experienceYears: true,
        districts: true, region: { select: { name: true } }, user: { select: { fullName: true, phone: true } },
        categories: { select: { category: { select: { name: true } } } } },
    });
    if (!p || p.verificationStatus !== 'PENDING' || p.revision !== item.revision) return 'SKIP';
    const chat = await verifiedAdminChat();
    const url = new URL(env.WEBAPP_URL);
    if (url.protocol !== 'https:' && !(env.NODE_ENV === 'test' && url.hostname === '127.0.0.1')) throw Error();
    url.searchParams.set('application', item.profileId);
    const text = [
      item.message === 'RESUBMITTED' ? '🔄 QAYTA YUBORILGAN USTA ARIZASI' : '🔔 YANGI USTA ARIZASI', '',
      '👤 Ism va familiya: ' + line(p.user.fullName), '📞 Telefon: ' + p.user.phone,
      '🛠 Mutaxassisligi: ' + p.categories.map(c => line(c.category.name)).join(', '),
      '📍 Viloyat: ' + (p.region?.name ?? 'Aniqlashtirilmagan'),
      '🏘 Xizmat hududlari: ' + p.districts.map(line).join(', '),
      '💼 Ish tajribasi: ' + p.experienceYears + ' yil',
      '📅 Ariza yuborilgan vaqt: ' + (p.submittedAt ? localTime.format(p.submittedAt) : 'Noma’lum'),
      '⏳ Holati: Tekshiruvda',
    ].join('\n');
    await sendTelegram(chat, { text, reply_markup: { inline_keyboard: [[{
      text: '🔍 Arizani ko‘rish', web_app: { url: url.href },
    }]] } });
    return;
  }
  const profile = await prisma.masterProfile.findUniqueOrThrow({
    where: { id: item.profileId }, select: { revision: true, verificationStatus: true, submittedAt: true, user: { select: { telegramId: true } } },
  });
  const admin = item.kind === 'OVERDUE';
  if (admin && (profile.revision !== item.revision || profile.verificationStatus !== 'PENDING' ||
    !profile.submittedAt || +now - +profile.submittedAt < reviewWindow)) return 'SKIP';
  const chat = admin ? await verifiedAdminChat() : profile.user.telegramId;
  if (!chat || !env.TELEGRAM_BOT_TOKEN) throw Error('CONFIG_OR_CHAT_MISSING');
  await sendTelegram(chat, { text: item.message, ...(!admin && { reply_markup: action(item.kind) }) });
}

// Both kinds of work share the same lease, deduplication and retry policy.
// Separate batches keep a large order audience from starving moderation.
async function processBatch(orders: boolean, now: Date, admin = false) {
  const due = { sentAt: null, cancelledAt: null, nextAttemptAt: { lte: now } };
  const orderBy: Prisma.ModerationNoticeOrderByWithRelationInput[] = [{ nextAttemptAt: 'asc' }, { id: 'asc' }];
  // Reserve capacity for personal messages even while broadcasting to hundreds of masters.
  const batch = await prisma.moderationNotice.findMany({
    where: { ...due, ...(orders ? { orderId: { not: null }, kind: { not: 'NEW_ORDER' } } : { orderId: null, kind: admin ? 'ADMIN_APPLICATION' : { not: 'ADMIN_APPLICATION' } }) },
    orderBy, take: orders ? 10 : 30,
  });
  if (orders) {
    batch.push(...await prisma.moderationNotice.findMany({
      where: { ...due, orderId: { not: null }, kind: 'NEW_ORDER' }, orderBy, take: 30 - batch.length,
    }));
  }
  for (const item of batch) {
    const claimed = await prisma.moderationNotice.updateMany({
      where: { ...due, id: item.id, attempts: item.attempts, revision: item.revision },
      data: { attempts: { increment: 1 }, nextAttemptAt: new Date(Math.max(Date.now(), now.getTime()) + 60_000) },
    });
    if (!claimed.count) continue;
    const where = { id: item.id, attempts: item.attempts + 1 };
    let result: Delivery | void;
    try {
      result = orders ? await deliverOrderNotice(item) : await deliverModeration(item, now);
    } catch (error) {
      const api = error instanceof TelegramError ? error : null;
      console.warn('[notice]', item.kind, api?.status ?? 'DELIVERY_FAILED');
      const replace = api?.uneditable && ['OFFERS','DIRECT_OPTIONS'].includes(item.kind);
      const permanent = orders && !replace && (api?.status === 403 || api?.status === 400);
      const seconds = api?.retryAfter ?? 60 * Math.min(60, 2 ** item.attempts);
      const retry = new Date(Math.max(Date.now(), now.getTime()) + 1000 * Math.max(1, seconds));
      await prisma.moderationNotice.updateMany({ where, data: {
        lastError: replace ? 'REPLACE_MESSAGE' : api?.status === 429 ? 'RATE_LIMIT' :
          error instanceof Error && error.message === 'CONFIG_OR_CHAT_MISSING' ? error.message : 'DELIVERY_FAILED',
        ...(replace && { messageId: null }),
        ...(permanent && { cancelledAt: now }),
        nextAttemptAt: replace ? now : retry,
      } });
      if (api?.status === 429) break;
      continue;
    }
    const ids = result && typeof result === 'object' ? result : {};
    // Persist the Telegram id even if a withdrawal, bid or close happened during I/O.
    // The new revision must remain pending, so it edits that id on the next pass.
    const saved = await prisma.moderationNotice.updateMany({
      where: { ...where, revision: item.revision },
      data: {
        ...ids, nextAttemptAt: now, lastError: result === 'FULL' ? 'FULL' : null,
        ...(result === 'SKIP' || result === 'FULL' ? { cancelledAt: now } : { sentAt: now }),
      },
    });
    if (!saved.count) {
      await prisma.moderationNotice.updateMany({ where, data: { ...ids, nextAttemptAt: now } });
    }
  }
}

export async function processModerationNotices(now = new Date()) {
  await reminders(now);
  await Promise.all([processBatch(false, now), processBatch(false, now, true)]);
}

export async function processOrderNotices(now = new Date()) {
  await queueUnanswered(now);
  await processBatch(true, now);
}

let wake: (() => void) | undefined;
export function wakeModerationWorker() {
  wake?.();
}

export function startModerationWorker() {
  // A large order broadcast must not delay a newly submitted application.
  let active = true;
  let running = false;
  let requested = false;
  let sendingOrders = false;
  const moderate = async () => {
    requested = true;
    if (running) return;
    running = true;
    try {
      while (active && requested) {
        requested = false;
        await processModerationNotices().catch(() => console.error('Moderatsiya xabarlarini tekshirib bo‘lmadi.'));
      }
    } finally { running = false; }
  };
  const tick = () => {
    void moderate();
    if (sendingOrders) return;
    sendingOrders = true;
    void processOrderNotices()
      .catch(() => console.error('Buyurtma xabarlarini tekshirib bo‘lmadi.'))
      .finally(() => { sendingOrders = false; });
  };
  wake = () => { void moderate(); };
  const timer = setInterval(tick, 10_000);
  tick();
  return () => { active = false; clearInterval(timer); wake = undefined; };
}
