import { randomBytes } from 'node:crypto';
import { Prisma } from '@prisma/client';
import { env } from '../config/env';
import { prisma } from '../config/prisma';
import { normalizePhone } from '../utils/phone';
import { hashPassword } from '../utils/password';

export class TelegramError extends Error {
  constructor(public status: number, public retryAfter?: number, public uneditable = false, public code = 'HTTP_' + status) {
    super('Telegram so‘rovi bajarilmadi.');
  }
}

export function webAppUrl() {
  try {
    const url = new URL(env.WEBAPP_URL);
    if (url.username || url.password || (url.protocol !== 'https:' &&
        !(env.NODE_ENV === 'test' && url.hostname === '127.0.0.1'))) throw Error();
    return url;
  } catch { throw new TelegramError(0, undefined, false, 'INVALID_WEBAPP_URL'); }
}

export async function sendTelegram(chatId: number | string, reply: { text: string; reply_markup?: unknown },
  messageId?: number | null): Promise<number | undefined> {
  if (!env.TELEGRAM_BOT_TOKEN) throw new TelegramError(0, undefined, false, 'CONFIG_MISSING');
  const method = messageId ? 'editMessageText' : 'sendMessage';
  const sent = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/${method}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chat_id: chatId, ...(messageId && { message_id: messageId }),
      link_preview_options: { is_disabled: true }, ...reply }),
    signal: AbortSignal.timeout(10_000),
  }).catch(error => { throw new TelegramError(0, undefined, false,
    ['TimeoutError','AbortError'].includes(error?.name) ? 'TIMEOUT' : 'NETWORK_ERROR'); });
  const body = await sent.json().catch(error => {
    if (['TimeoutError','AbortError'].includes(error?.name)) throw new TelegramError(0, undefined, false, 'TIMEOUT');
    return null;
  }) as {
    ok?: boolean; description?: string; error_code?: number; parameters?: { retry_after?: number };
    result?: { message_id?: number };
  } | null;
  if (!sent.ok || !body?.ok) {
    const reason = body?.description ?? '';
    const status = body?.error_code ?? sent.status;
    if (status === 400 && /web app.*url|web_app_url|button_url_invalid/i.test(reason))
      throw new TelegramError(status, undefined, false, 'INVALID_WEBAPP_URL');
    if (messageId && status === 400 && /message is not modified/i.test(reason)) return messageId;
    throw new TelegramError(status, body?.parameters?.retry_after,
      !!messageId && status === 400 && /message (?:to edit not found|can't be edited|cannot be edited|not found)|message_id_invalid/i.test(reason));
  }
  return body.result?.message_id ?? messageId ?? undefined;
}

interface Message {
  from: { id: number; first_name?: string; last_name?: string };
  text?: string;
  contact?: { user_id?: number; phone_number: string };
}

const welcome = '👋 UstaTop platformasiga xush kelibsiz!\n\n' +
  'Ishonchli ustalarni toping yoki o‘z xizmatlaringiz orqali yangi buyurtmalar oling.\n\n' +
  'Davom etish uchun telefon raqamingizni ulashing.';
const keyboard = {
  keyboard: [[{ text: '📱 Telefon raqamimni ulashish', request_contact: true }]],
  resize_keyboard: true,
  one_time_keyboard: true,
};
function openApp(text: string) {
  return {
    text,
    reply_markup: {
      inline_keyboard: [[{ text: 'UstaTop ilovasini ochish', web_app: { url: env.WEBAPP_URL } }]],
    },
  };
}

async function processUpdate(tx: Prisma.TransactionClient, updateId: number, msg: Message) {
  // Deduplicate delivery and account changes in the same transaction.
  const receipt = await tx.telegramUpdate.createMany({ data: [{ updateId }], skipDuplicates: true });
  if (!receipt.count) return null;
  const telegramId = String(msg.from.id);
  const select = { id: true, phone: true, telegramId: true, phoneVerifiedAt: true, role: true, isActive: true };
  const linked = await tx.user.findUnique({ where: { telegramId }, select });
  const conflict = { text: 'Hisobni bog‘lab bo‘lmadi. Avvalgi hisobingizni tekshiring.' };
  if (linked && !linked.isActive) return conflict;
  // Administrators may sign in, but the self-service number-change flow is not for admins.
  if (linked?.role === 'ADMIN' && linked.phoneVerifiedAt) {
    return msg.text === '/start' || (msg.contact?.user_id === msg.from.id &&
      normalizePhone(msg.contact.phone_number) === linked.phone)
      ? openApp('Administrator hisobingiz bog‘langan.') : conflict;
  }
  if (linked?.phoneVerifiedAt && (msg.text === '/phone' || msg.text === '/start change_phone')) {
    const intent = { userId: linked.id, phone: linked.phone, expiresAt: new Date(Date.now() + 600_000) };
    await tx.telegramLink.upsert({ where: { telegramId }, create: { telegramId, ...intent }, update: intent });
    return { text: 'Raqamingizni yangilash uchun 10 daqiqa ichida Telegramdagi yangi kontaktingizni ulashing.', reply_markup: keyboard };
  }
  if (msg.text && /^\/start(?:@\w+)?(?:\s|$)/.test(msg.text)) {
    return linked?.phoneVerifiedAt
      ? openApp('UstaTop platformasiga xush kelibsiz!')
      : { text: welcome, reply_markup: keyboard };
  }

  const raw = msg.contact?.phone_number.trim() ?? '';
  const phone = normalizePhone(raw);
  if (msg.contact?.user_id !== msg.from.id || !/^\+?[\d ()-]+$/.test(raw) ||
      !/^\+[1-9]\d{8,14}$/.test(phone)) {
    return { text: 'Tugma orqali faqat o‘zingizning telefon raqamingizni ulashing.', reply_markup: keyboard };
  }

  if (linked?.phoneVerifiedAt) {
    const intent = await tx.telegramLink.deleteMany({
      where: { telegramId, userId: linked.id, phone: linked.phone, expiresAt: { gt: new Date() } },
    });
    if (linked.phone !== phone) {
      if (!intent.count || await tx.user.findUnique({ where: { phone } })) return conflict;
      await tx.$queryRaw`SELECT id FROM users WHERE id=${linked.id}::uuid FOR UPDATE`;
      const profile = await tx.masterProfile.findUnique({ where: { userId: linked.id } });
      if (profile?.verificationStatus === 'PENDING') return { text: 'Tekshiruv tugaguncha raqamni o‘zgartirib bo‘lmaydi.' };
      if (profile && await tx.offer.count({ where: { masterId: profile.id, selectedForOrder: { status: 'MATCHED' } } })) {
        return { text: 'Raqamni yangilashdan avval tanlangan buyurtmani yakunlang.' };
      }
      const changed = await tx.user.updateMany({
        where: { id: linked.id, isActive: true, role: { not: 'ADMIN' }, phone: linked.phone, telegramId },
        data: { phone, phoneVerifiedAt: new Date(), phoneVerificationMethod: 'TELEGRAM_CONTACT' },
      });
      return changed.count ? openApp('Yangi telefon raqamingiz tasdiqlandi.') : conflict;
    }
  }
  if (linked && linked.phone !== phone) return conflict;
  const owner = await tx.user.findUnique({ where: { phone }, select });
  if (owner) {
    if (!owner.isActive || (owner.telegramId && owner.telegramId !== telegramId)) {
      return conflict;
    }
    if (owner.telegramId === telegramId && owner.phoneVerifiedAt) return openApp('Raqam tasdiqlangan.');
    // The contact alone never grants access to a pre-existing password account.
    const proof = { userId: owner.id, phone, expiresAt: new Date(Date.now() + 600_000) };
    await tx.telegramLink.deleteMany({ where: { expiresAt: { lte: new Date() } } });
    await tx.telegramLink.upsert({
      where: { telegramId }, create: { telegramId, ...proof }, update: proof,
    });
    return openApp('Mavjud hisobingizni bog‘lash uchun 10 daqiqa ichida ilovani oching va rozilik bildiring.');
  }

  const name = [msg.from.first_name, msg.from.last_name].filter(Boolean).join(' ').trim();
  await tx.user.create({
    data: {
      fullName: Array.from(name || 'UstaTop foydalanuvchisi').slice(0, 120).join(''),
      phone, telegramId, phoneVerifiedAt: new Date(), phoneVerificationMethod: 'TELEGRAM_CONTACT',
      // A Telegram-only account has no known password for the legacy web login.
      passwordHash: await hashPassword(randomBytes(32).toString('hex')),
    },
  });
  return openApp('Telefon raqamingiz Telegram orqali tasdiqlandi.');
}

export async function handleTelegramMessage(id: number, msg: Message) {
  const run = () => prisma.$transaction(tx => processUpdate(tx, id, msg));
  try {
    return await run();
  } catch (error) {
    // A simultaneous signup can win either unique key. Resolve the committed owner anew.
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') return run();
    throw error;
  }
}
