import { Prisma } from '@prisma/client';
import { prisma } from '../config/prisma';
import { AppError } from '../utils/appError';
import { UpdateMyUserInput } from '../validators/user.validator';

import { profileAreas } from './areas.service';
import { applyProfileEdit } from './master.service';

const userProfileSelect = {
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

export async function updateMyUserProfile(userId: string, input: UpdateMyUserInput) {
  const updated = await prisma.$transaction(async tx => {
    await tx.$queryRaw`SELECT id FROM users WHERE id=${userId}::uuid FOR UPDATE`;
    const existing = await tx.user.findUnique({ where: { id: userId }, select: { masterProfile: { select: { id: true } } } });
    if (!existing) throw AppError.notFound('Hisob topilmadi.', 'USER_NOT_FOUND');
    if (existing.masterProfile) {
      await applyProfileEdit(tx, userId, input);
      return tx.user.findUniqueOrThrow({ where: { id: userId }, select: userProfileSelect });
    }
    return tx.user.update({ where: { id: userId }, data: input, select: userProfileSelect });
  });

  return {
    ...updated,
    masterProfile: updated.masterProfile
      ? {
          ...updated.masterProfile,
          ratingAvg: Number(updated.masterProfile.ratingAvg),
          categories: updated.masterProfile.categories.map((entry) => entry.category),
        }
      : null,
  };
}
