import { createHmac, timingSafeEqual } from 'node:crypto';
import { AppError } from './appError';

const MAX_INIT_DATA_AGE_SECONDS = 24 * 60 * 60;
const MAX_FUTURE_AUTH_DATE_SECONDS = 60;

interface TelegramUser {
  id: string;
  firstName: string;
  lastName?: string;
}

function invalidTelegramAuth(): never {
  throw AppError.unauthorized(
    'Invalid or expired Telegram authentication data',
    'INVALID_TELEGRAM_INIT_DATA',
  );
}

export function verifyTelegramInitData(initData: string, botToken: string): TelegramUser {
  const params = new URLSearchParams(initData);
  const entries = Array.from(params.entries());
  const keys = new Set(entries.map(([key]) => key));

  if (keys.size !== entries.length) {
    invalidTelegramAuth();
  }

  const hash = params.get('hash');
  if (!hash || !/^[a-f0-9]{64}$/i.test(hash)) {
    invalidTelegramAuth();
  }

  const dataCheckString = entries
    .filter(([key]) => key !== 'hash')
    .sort(([left], [right]) => (left < right ? -1 : left > right ? 1 : 0))
    .map(([key, value]) => `${key}=${value}`)
    .join('\n');
  const secretKey = createHmac('sha256', 'WebAppData').update(botToken).digest();
  const expectedHash = createHmac('sha256', secretKey).update(dataCheckString).digest();
  const receivedHash = Buffer.from(hash, 'hex');

  if (!timingSafeEqual(expectedHash, receivedHash)) {
    invalidTelegramAuth();
  }

  const authDateValue = params.get('auth_date');
  if (!authDateValue || !/^\d{1,12}$/.test(authDateValue)) {
    invalidTelegramAuth();
  }

  const authDate = Number(authDateValue);
  const age = Math.floor(Date.now() / 1000) - authDate;
  if (
    !Number.isSafeInteger(authDate) ||
    age > MAX_INIT_DATA_AGE_SECONDS ||
    age < -MAX_FUTURE_AUTH_DATE_SECONDS
  ) {
    invalidTelegramAuth();
  }

  let telegramUserData: unknown;
  try {
    telegramUserData = JSON.parse(params.get('user') ?? '');
  } catch {
    invalidTelegramAuth();
  }

  if (typeof telegramUserData !== 'object' || telegramUserData === null) {
    invalidTelegramAuth();
  }

  const user = telegramUserData as Record<string, unknown>;
  const rawId = user.id;
  const numericId =
    typeof rawId === 'number'
      ? rawId
      : typeof rawId === 'string' && /^\d{1,16}$/.test(rawId)
        ? Number(rawId)
        : NaN;
  const firstName = typeof user.first_name === 'string' ? user.first_name.trim() : '';
  const lastName = typeof user.last_name === 'string' ? user.last_name.trim() : '';

  if (
    !Number.isSafeInteger(numericId) ||
    numericId <= 0 ||
    !firstName ||
    firstName.length > 64 ||
    lastName.length > 64
  ) {
    invalidTelegramAuth();
  }

  return {
    id: String(numericId),
    firstName,
    ...(lastName ? { lastName } : {}),
  };
}
