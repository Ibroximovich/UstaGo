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
import { verifyTelegramInitData } from '../utils/telegram';
import { LoginInput, RegisterInput } from '../validators/auth.validator';

const userPublicSelect = {
  id: true,
  fullName: true,
  phone: true,
  avatarUrl: true,
  role: true,
  telegramId: true,
  isActive: true,
  createdAt: true,
  updatedAt: true,
  masterProfile: {
    select: {
      id: true,
      userId: true,
      bio: true,
      experienceYears: true,
      districts: true,
      portfolioImages: true,
      isAvailable: true,
      verificationStatus: true,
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
) {
  const accessToken = signAccessToken({
    sub: user.id,
    role: user.role,
    phone: user.phone,
  });

  const refreshToken = generateRefreshToken();
  const tokenHash = hashRefreshToken(refreshToken);

  await db.refreshToken.create({
    data: {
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
        ...(input.role === 'MASTER'
          ? {
              masterProfile: {
                create: {
                  verificationStatus: VerificationStatus.PENDING,
                  isAvailable: true,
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

export async function refreshAuthSession(rawRefreshToken: string) {
  const tokenHash = hashRefreshToken(rawRefreshToken);

  return prisma.$transaction(async (tx) => {
    const stored = await tx.refreshToken.findUnique({
      where: { tokenHash },
      include: {
        user: {
          select: userPublicSelect,
        },
      },
    });

    if (!stored || stored.revokedAt !== null || stored.expiresAt <= new Date()) {
      throw AppError.unauthorized(
        'Refresh token is invalid or expired',
        'INVALID_REFRESH_TOKEN',
      );
    }

    if (!stored.user.isActive) {
      await tx.refreshToken.update({
        where: { id: stored.id },
        data: { revokedAt: new Date() },
      });
      throw AppError.forbidden('Your account has been deactivated', 'ACCOUNT_DISABLED');
    }

    // Rotate refresh token (revoke old one and issue a new 30-day token)
    await tx.refreshToken.update({
      where: { id: stored.id },
      data: { revokedAt: new Date() },
    });

    return issueAuthSession(stored.user, tx);
  });
}

export async function logoutUser(rawRefreshToken?: string) {
  if (!rawRefreshToken) {
    return;
  }

  const tokenHash = hashRefreshToken(rawRefreshToken);
  await prisma.refreshToken.updateMany({
    where: {
      tokenHash,
      revokedAt: null,
    },
    data: {
      revokedAt: new Date(),
    },
  });
}

export async function loginWithTelegram(initData: string) {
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

  const user = await prisma.user.findUnique({
    where: { telegramId: String(tgUser.id) },
    select: userPublicSelect,
  });

  if (!user) {
    throw AppError.notFound(
      'No UstaTop account is linked to this Telegram profile',
      'TELEGRAM_USER_NOT_LINKED',
    );
  }

  if (!user.isActive) {
    throw AppError.forbidden('Your account has been deactivated', 'ACCOUNT_DISABLED');
  }

  return issueAuthSession(user);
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
