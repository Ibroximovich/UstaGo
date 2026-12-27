import { Prisma } from '@prisma/client';
import { prisma } from '../config/prisma';
import { AppError } from '../utils/appError';
import { UpdateMyUserInput } from '../validators/user.validator';

const userProfileSelect = {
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

export async function updateMyUserProfile(userId: string, input: UpdateMyUserInput) {
  const existing = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true },
  });

  if (!existing) {
    throw AppError.notFound('User not found', 'USER_NOT_FOUND');
  }

  const updateData: Prisma.UserUpdateInput = {};
  if (input.fullName !== undefined) updateData.fullName = input.fullName;
  if (input.avatarUrl !== undefined) updateData.avatarUrl = input.avatarUrl;

  const updated = await prisma.user.update({
    where: { id: userId },
    data: updateData,
    select: userProfileSelect,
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
