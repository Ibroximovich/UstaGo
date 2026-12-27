import crypto from 'crypto';

export interface VerifiedTelegramUser {
  id: number;
  first_name?: string;
  last_name?: string;
  username?: string;
}

const MAX_AUTH_AGE_SECONDS = 24 * 60 * 60; // 24 hours

/**
 * Verifies Telegram Mini App WebApp.initData using HMAC-SHA256
 * per Telegram Bot API specification.
 */
export function verifyTelegramInitData(
  initData: string,
  botToken: string,
): VerifiedTelegramUser | null {
  if (!initData || !botToken) {
    return null;
  }

  const params = new URLSearchParams(initData);
  const providedHash = params.get('hash');
  if (!providedHash) {
    return null;
  }

  params.delete('hash');

  const dataCheckString = Array.from(params.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, value]) => `${key}=${value}`)
    .join('\n');

  const secretKey = crypto.createHmac('sha256', 'WebAppData').update(botToken).digest();
  const computedHash = crypto
    .createHmac('sha256', secretKey)
    .update(dataCheckString)
    .digest('hex');

  const providedBuf = Buffer.from(providedHash, 'hex');
  const computedBuf = Buffer.from(computedHash, 'hex');
  if (providedBuf.length !== computedBuf.length) {
    return null;
  }
  if (!crypto.timingSafeEqual(providedBuf, computedBuf)) {
    return null;
  }

  const authDateRaw = params.get('auth_date');
  const authDate = authDateRaw ? Number(authDateRaw) : 0;
  const nowSeconds = Math.floor(Date.now() / 1000);
  if (!authDate || nowSeconds - authDate > MAX_AUTH_AGE_SECONDS) {
    return null;
  }

  const rawUser = params.get('user');
  if (!rawUser) {
    return null;
  }

  try {
    const parsed = JSON.parse(rawUser) as Partial<VerifiedTelegramUser>;
    if (typeof parsed.id !== 'number') {
      return null;
    }
    return parsed as VerifiedTelegramUser;
  } catch {
    return null;
  }
}
