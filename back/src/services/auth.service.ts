import { randomBytes } from 'node:crypto';
import { Prisma, UserRole, VerificationStatus } from '@prisma/client';
import { prisma } from '../config/prisma';
import { env } from '../config/env';
import { AppError } from '../utils/appError';
import { signAccessToken } from '../utils/jwt';
import { hashPassword, verifyPassword } from '../utils/password';
import { verifyTelegramInitData } from '../utils/telegram';
import {
  LoginInput,
  RegisterInput,
  TelegramAuthInput,
} from '../validators/auth.validator';

const userPublicSelect = {
  id: true,
  fullName: true,
  phone: true,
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

  const createdUser = await prisma.$transaction(async (tx) => {
    const user = await tx.user.create({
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

    return user;
  });

  const accessToken = signAccessToken({
    sub: createdUser.id,
    role: createdUser.role,
    phone: createdUser.phone,
  });

  return {
    accessToken,
    user: serializeUser(createdUser),
  };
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

  const accessToken = signAccessToken({
    sub: user.id,
    role: user.role,
    phone: user.phone,
  });

  const { passwordHash: _passwordHash, ...publicUser } = user;

  return {
    accessToken,
    user: serializeUser(publicUser),
  };
}

export async function loginWithTelegram(input: TelegramAuthInput) {
  if (!env.TELEGRAM_BOT_TOKEN) {
    throw AppError.serviceUnavailable(
      'Telegram authentication is not configured',
      'TELEGRAM_AUTH_UNAVAILABLE',
    );
  }

  const telegramUser = verifyTelegramInitData(input.initData, env.TELEGRAM_BOT_TOKEN);
  const existingUser = await prisma.user.findUnique({
    where: { telegramId: telegramUser.id },
    select: userPublicSelect,
  });

  if (existingUser) {
    if (!existingUser.isActive) {
      throw AppError.forbidden('Your account has been deactivated', 'ACCOUNT_DISABLED');
    }

    return {
      accessToken: signAccessToken({
        sub: existingUser.id,
        role: existingUser.role,
        phone: existingUser.phone,
      }),
      user: serializeUser(existingUser),
    };
  }

  const role = input.role === 'MASTER' ? UserRole.MASTER : UserRole.CLIENT;
  const passwordHash = await hashPassword(randomBytes(32).toString('hex'));
  const user = await prisma.user.upsert({
    where: { telegramId: telegramUser.id },
    update: {},
    create: {
      telegramId: telegramUser.id,
      fullName: [telegramUser.firstName, telegramUser.lastName]
        .filter(Boolean)
        .join(' ')
        .slice(0, 120),
      phone: `tg:${telegramUser.id}`,
      passwordHash,
      role,
      ...(role === UserRole.MASTER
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

  if (!user.isActive) {
    throw AppError.forbidden('Your account has been deactivated', 'ACCOUNT_DISABLED');
  }

  return {
    accessToken: signAccessToken({
      sub: user.id,
      role: user.role,
      phone: user.phone,
    }),
    user: serializeUser(user),
  };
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
