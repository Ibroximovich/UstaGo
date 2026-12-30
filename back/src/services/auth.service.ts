import { randomUUID } from 'node:crypto';
import { Prisma, UserRole, VerificationStatus } from '@prisma/client';
import { env } from '../config/env';
import { prisma } from '../config/prisma';
import { AppError } from '../utils/appError';
import {
  generateRefreshToken,
  getRefreshTokenExpiresAt,
  hashRefreshToken,
  signAccessToken,
} from '../utils/jwt';
import { hashPassword, verifyPassword } from '../utils/password';
import { profileAreas } from './areas.service';
import { verifyTelegramInitData } from '../utils/telegram';
import { LoginInput, RegisterInput, TelegramLinkInput } from '../validators/auth.validator';

const userPublicSelect = {
  id: true,
  fullName: true,
  phone: true,
  avatarUrl: true,
  role: true,
  telegramId: true,
  phoneVerifiedAt: true,
  phoneVerificationMethod: true,
  preferredMode: true,
  isActive: true,
  createdAt: true,
  updatedAt: true,
  masterProfile: {
    select: {
      id: true,
      userId: true,
      bio: true,
      experienceYears: true,
      districts: true, ...profileAreas,
      portfolioImages: true,
      isAvailable: true,
      verificationStatus: true,
      moderationReason: true,
      submittedAt: true,
      revision: true,
      ratingAvg: true,
      ratingCount: true,
      createdAt: true,
      updatedAt: true,
      categories: {
        select: {
          category: {
            select: {
              id: true,
              name: true,
              slug: true,
              icon: true,
            },
          },
        },
      },
    },
  },
} satisfies Prisma.UserSelect;

type PublicUserWithProfile = Prisma.UserGetPayload<{ select: typeof userPublicSelect }>;

function serializeUser(user: PublicUserWithProfile) {
  return {
    ...user,
    masterProfile: user.masterProfile
      ? {
          ...user.masterProfile,
          ratingAvg: Number(user.masterProfile.ratingAvg),
          categories: user.masterProfile.categories.map((entry) => entry.category),
        }
      : null,
  };
}

async function issueAuthSession(
  user: PublicUserWithProfile,
  db: Prisma.TransactionClient | typeof prisma = prisma,
  existingSession?: string,
) {
  const sessionId = existingSession ?? randomUUID();
  const accessToken = signAccessToken({
    sub: user.id,
    sid: sessionId,
    role: user.role,
    phone: user.phone,
  });

  const refreshToken = generateRefreshToken();
  const tokenHash = hashRefreshToken(refreshToken);

  await db.refreshToken.create({
    data: {
      id: existingSession ? undefined : sessionId,
      sessionId,
      userId: user.id,
      tokenHash,
      expiresAt: getRefreshTokenExpiresAt(),
    },
  });

  return {
    accessToken,
    refreshToken,
    user: serializeUser(user),
  };
}

export async function registerUser(input: RegisterInput) {
  const existing = await prisma.user.findUnique({
    where: { phone: input.phone },
    select: { id: true },
  });

  if (existing) {
    throw AppError.conflict(
      'An account with this phone number already exists',
      'PHONE_ALREADY_EXISTS',
    );
  }

  const passwordHash = await hashPassword(input.password);

  return prisma.$transaction(async (tx) => {
    const createdUser = await tx.user.create({
      data: {
        fullName: input.fullName,
        phone: input.phone,
        passwordHash,
        role: input.role === 'MASTER' ? UserRole.MASTER : UserRole.CLIENT,
        preferredMode: input.role,
        ...(input.role === 'MASTER'
          ? {
              masterProfile: {
                create: {
                  verificationStatus: VerificationStatus.DRAFT,
                  isAvailable: false,
                },
              },
            }
          : {}),
      },
      select: userPublicSelect,
    });

    return issueAuthSession(createdUser, tx);
  });
}

export async function loginUser(input: LoginInput) {
  const user = await prisma.user.findUnique({
    where: { phone: input.phone },
    select: {
      ...userPublicSelect,
      passwordHash: true,
    },
  });

  if (!user) {
    throw AppError.unauthorized('Invalid phone number or password', 'INVALID_CREDENTIALS');
  }

  const isPasswordValid = await verifyPassword(input.password, user.passwordHash);
  if (!isPasswordValid) {
    throw AppError.unauthorized('Invalid phone number or password', 'INVALID_CREDENTIALS');
  }

  if (!user.isActive) {
    throw AppError.forbidden('Your account has been deactivated', 'ACCOUNT_DISABLED');
  }

  const { passwordHash: _passwordHash, ...publicUser } = user;

  return issueAuthSession(publicUser);
}

// The initial refresh row is retained as a stable lock across token rotations.
async function lockSession(tx: Prisma.TransactionClient, sessionId: string) {
  await tx.$queryRaw`SELECT id FROM refresh_tokens WHERE id = ${sessionId}::uuid FOR UPDATE`;
}

export async function refreshAuthSession(rawRefreshToken: string) {
  const tokenHash = hashRefreshToken(rawRefreshToken);
  return prisma.$transaction(async tx => {
    const stored = await tx.refreshToken.findUnique({ where: { tokenHash } });
    const invalid = () => AppError.unauthorized('Sessiya muddati tugagan.', 'INVALID_REFRESH_TOKEN');
    if (!stored || stored.revokedAt) throw invalid();

    await lockSession(tx, stored.sessionId);
    const now = new Date();
    const used = await tx.refreshToken.updateMany({
      where: { id: stored.id, revokedAt: null, expiresAt: { gt: now } },
      data: { revokedAt: now },
    });
    if (used.count !== 1) throw invalid();
    const user = await tx.user.findUniqueOrThrow({ where: { id: stored.userId }, select: userPublicSelect });
    if (!user.isActive) {
      throw AppError.forbidden('Your account has been deactivated', 'ACCOUNT_DISABLED');
    }
    return issueAuthSession(user, tx, stored.sessionId);
  });
}

export async function logoutUser(rawRefreshToken?: string, accessSessionId?: string) {
  await prisma.$transaction(async tx => {
    const token = rawRefreshToken ? await tx.refreshToken.findUnique({
      where: { tokenHash: hashRefreshToken(rawRefreshToken) }, select: { sessionId: true },
    }) : null;
    if (accessSessionId && token && token.sessionId !== accessSessionId) {
      throw AppError.badRequest('Tokenlar turli sessiyalarga tegishli.', undefined, 'SESSION_MISMATCH');
    }
    const sessionId = accessSessionId ?? token?.sessionId;
    if (!sessionId) return;
    await lockSession(tx, sessionId);
    await tx.refreshToken.updateMany({
      where: { sessionId, revokedAt: null }, data: { revokedAt: new Date() },
    });
  });
}

function telegramIdentity(initData: string) {
  if (!env.TELEGRAM_BOT_TOKEN) {
    throw AppError.serviceUnavailable(
      'Telegram authentication is not configured on the server',
      'TELEGRAM_AUTH_NOT_CONFIGURED',
    );
  }

  const tgUser = verifyTelegramInitData(initData, env.TELEGRAM_BOT_TOKEN);
  if (!tgUser) {
    throw AppError.unauthorized('Invalid Telegram initData signature', 'INVALID_TELEGRAM_DATA');
  }

  return String(tgUser.id);
}

export async function loginWithTelegram(initData: string) {
  const telegramId = telegramIdentity(initData);
  const user = await prisma.user.findUnique({
    where: { telegramId },
    select: userPublicSelect,
  });

  if (user && !user.isActive) {
    throw AppError.forbidden('Telegram orqali kirish yopiq.', 'ACCOUNT_DISABLED');
  }
  if (!user?.phoneVerifiedAt || user.phoneVerificationMethod !== 'TELEGRAM_CONTACT') {
    const proof = await prisma.telegramLink.findUnique({ where: { telegramId } });
    if (proof && proof.expiresAt > new Date()) {
      throw AppError.conflict('Mavjud hisobni bog‘lash uchun rozilik kerak.', 'TELEGRAM_LINK_REQUIRED');
    }
    throw AppError.notFound(
      'No UstaTop account is linked to this Telegram profile',
      'TELEGRAM_USER_NOT_LINKED',
    );
  }

  return issueAuthSession(user);
}

export async function linkTelegram(input: TelegramLinkInput) {
  const telegramId = telegramIdentity(input.initData);
  const proof = await prisma.telegramLink.findUnique({
    where: { telegramId },
    include: { user: { select: { passwordHash: true, role: true } } },
  });
  if (!input.consent || !proof || proof.expiresAt <= new Date()) {
    throw AppError.forbidden('Telefonni qayta tasdiqlang.', 'CONTACT_REQUIRED');
  }
  if (!await verifyPassword(input.password, proof.user.passwordHash)) {
    throw AppError.unauthorized('Parol noto‘g‘ri.', 'INVALID_CREDENTIALS');
  }

  return prisma.$transaction(async tx => {
    const consumed = await tx.telegramLink.deleteMany({
      where: { telegramId, userId: proof.userId, phone: proof.phone, expiresAt: { gt: new Date() } },
    });
    if (consumed.count !== 1) throw AppError.conflict('Kontakt eskirgan.', 'CONTACT_REQUIRED');
    const result = await tx.user.updateMany({
      where: {
        id: proof.userId, phone: proof.phone, passwordHash: proof.user.passwordHash,
        role: proof.user.role, isActive: true, phoneVerifiedAt: null,
        OR: [{ telegramId: null }, { telegramId }],
      },
      data: { telegramId, phoneVerifiedAt: new Date(), phoneVerificationMethod: 'TELEGRAM_CONTACT' },
    });
    if (result.count !== 1) throw AppError.conflict('Hisobni bog‘lab bo‘lmadi.', 'LINK_CONFLICT');
    const user = await tx.user.findUniqueOrThrow({ where: { id: proof.userId }, select: userPublicSelect });
    return issueAuthSession(user, tx);
  });
}

export async function changeMode(userId: string, mode: 'CLIENT' | 'MASTER') {
  return prisma.$transaction(async tx => {
    // Serialize concurrent onboarding requests without changing the account role.
    const changed = await tx.user.updateMany({
      where: { id: userId, isActive: true, role: { not: 'ADMIN' } },
      data: { preferredMode: mode },
    });
    if (changed.count !== 1) throw AppError.forbidden('Rejimni o‘zgartirib bo‘lmaydi.');
    if (mode === 'MASTER') {
      const profile = await tx.masterProfile.upsert({
        where: { userId }, create: { userId }, update: {}, select: { verificationStatus: true },
      });
      if (profile.verificationStatus === 'BLOCKED') {
        throw AppError.forbidden('Usta profilingiz bloklangan.', 'MASTER_BLOCKED');
      }
    }
    return serializeUser(await tx.user.findUniqueOrThrow({ where: { id: userId }, select: userPublicSelect }));
  });
}

export async function getCurrentUser(userId: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: userPublicSelect,
  });

  if (!user) {
    throw AppError.notFound('User not found', 'USER_NOT_FOUND');
  }

  return serializeUser(user);
}
