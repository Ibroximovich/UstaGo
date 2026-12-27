import { Prisma, VerificationStatus } from '@prisma/client';
import { prisma } from '../config/prisma';
import { AppError } from '../utils/appError';
import { ListMastersQuery, UpdateMasterProfileInput } from '../validators/master.validator';

const publicCategorySelect = {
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
  where: {
    category: {
      isActive: true,
    },
  },
} satisfies Prisma.MasterProfile$categoriesArgs;

const publicMasterSelect = {
  id: true,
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
  user: {
    select: {
      id: true,
      fullName: true,
      avatarUrl: true,
    },
  },
  categories: publicCategorySelect,
} satisfies Prisma.MasterProfileSelect;

const publicMasterDetailSelect = {
  ...publicMasterSelect,
  reviews: {
    select: {
      id: true,
      rating: true,
      comment: true,
      createdAt: true,
      client: {
        select: {
          id: true,
          fullName: true,
        },
      },
    },
    orderBy: { createdAt: 'desc' as const },
    take: 10,
  },
} satisfies Prisma.MasterProfileSelect;

const ownMasterProfileSelect = {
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
  user: {
    select: {
      id: true,
      fullName: true,
      phone: true,
      avatarUrl: true,
      role: true,
      telegramId: true,
      isActive: true,
    },
  },
  categories: {
    select: {
      category: {
        select: {
          id: true,
          name: true,
          slug: true,
          icon: true,
          isActive: true,
        },
      },
    },
  },
} satisfies Prisma.MasterProfileSelect;

function serializeMaster<
  T extends {
    ratingAvg: Prisma.Decimal;
    categories: Array<{ category: unknown }>;
  },
>(master: T) {
  return {
    ...master,
    ratingAvg: Number(master.ratingAvg),
    categories: master.categories.map((entry) => entry.category),
  };
}

export async function listPublicMasters(query: ListMastersQuery) {
  const { categoryId, categorySlug, district, isAvailable, minRating, search, page, limit } = query;

  const where: Prisma.MasterProfileWhereInput = {
    verificationStatus: VerificationStatus.APPROVED,
    user: {
      isActive: true,
    },
  };

  if (categoryId || categorySlug) {
    where.categories = {
      some: {
        category: {
          isActive: true,
          ...(categoryId ? { id: categoryId } : {}),
          ...(categorySlug ? { slug: categorySlug } : {}),
        },
      },
    };
  }

  if (district) {
    where.districts = { has: district };
  }

  if (isAvailable !== undefined) {
    where.isAvailable = isAvailable;
  }

  if (minRating !== undefined) {
    where.ratingAvg = { gte: minRating };
  }

  if (search) {
    where.OR = [
      {
        user: {
          fullName: {
            contains: search,
            mode: 'insensitive',
          },
        },
      },
      {
        bio: {
          contains: search,
          mode: 'insensitive',
        },
      },
    ];
  }

  const skip = (page - 1) * limit;

  const [masters, total] = await prisma.$transaction([
    prisma.masterProfile.findMany({
      where,
      select: publicMasterSelect,
      orderBy: [
        { isAvailable: 'desc' },
        { ratingAvg: 'desc' },
        { ratingCount: 'desc' },
        { createdAt: 'desc' },
      ],
      skip,
      take: limit,
    }),
    prisma.masterProfile.count({ where }),
  ]);

  return {
    items: masters.map(serializeMaster),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
}

export async function getPublicMasterById(id: string) {
  const master = await prisma.masterProfile.findFirst({
    where: {
      id,
      verificationStatus: VerificationStatus.APPROVED,
      user: {
        isActive: true,
      },
    },
    select: publicMasterDetailSelect,
  });

  if (!master) {
    throw AppError.notFound('Master profile not found', 'MASTER_NOT_FOUND');
  }

  return serializeMaster(master);
}

export async function getMyMasterProfile(userId: string) {
  const profile = await prisma.masterProfile.findUnique({
    where: { userId },
    select: ownMasterProfileSelect,
  });

  if (!profile) {
    throw AppError.notFound('Master profile not found for this account', 'MASTER_PROFILE_NOT_FOUND');
  }

  return serializeMaster(profile);
}

export async function updateMyMasterProfile(userId: string, input: UpdateMasterProfileInput) {
  const updated = await prisma.$transaction(async (tx) => {
    const existing = await tx.masterProfile.findUnique({
      where: { userId },
      select: { id: true },
    });

    if (!existing) {
      throw AppError.notFound(
        'Master profile not found for this account',
        'MASTER_PROFILE_NOT_FOUND',
      );
    }

    if (input.categoryIds !== undefined) {
      if (input.categoryIds.length > 0) {
        const activeCategories = await tx.category.findMany({
          where: {
            id: { in: input.categoryIds },
            isActive: true,
          },
          select: { id: true },
        });

        const foundIds = new Set(activeCategories.map((c) => c.id));
        const invalidIds = input.categoryIds.filter((id) => !foundIds.has(id));

        if (invalidIds.length > 0) {
          throw AppError.badRequest(
            'One or more selected categories do not exist or are inactive',
            { invalidCategoryIds: invalidIds },
            'INVALID_CATEGORIES',
          );
        }
      }

      await tx.masterCategory.deleteMany({
        where: { masterProfileId: existing.id },
      });

      if (input.categoryIds.length > 0) {
        await tx.masterCategory.createMany({
          data: input.categoryIds.map((categoryId) => ({
            masterProfileId: existing.id,
            categoryId,
          })),
          skipDuplicates: true,
        });
      }
    }

    if (input.avatarUrl !== undefined) {
      await tx.user.update({
        where: { id: userId },
        data: { avatarUrl: input.avatarUrl },
      });
    }

    const updateData: Prisma.MasterProfileUpdateInput = {};
    if (input.bio !== undefined) updateData.bio = input.bio;
    if (input.experienceYears !== undefined) updateData.experienceYears = input.experienceYears;
    if (input.districts !== undefined) updateData.districts = input.districts;
    if (input.portfolioImages !== undefined) updateData.portfolioImages = input.portfolioImages;

    if (Object.keys(updateData).length > 0) {
      return tx.masterProfile.update({
        where: { id: existing.id },
        data: updateData,
        select: ownMasterProfileSelect,
      });
    }

    return tx.masterProfile.findUniqueOrThrow({
      where: { id: existing.id },
      select: ownMasterProfileSelect,
    });
  });

  return serializeMaster(updated);
}

export async function updateMyAvailability(userId: string, isAvailable: boolean) {
  const existing = await prisma.masterProfile.findUnique({
    where: { userId },
    select: {
      id: true,
      verificationStatus: true,
    },
  });

  if (!existing) {
    throw AppError.notFound('Master profile not found for this account', 'MASTER_PROFILE_NOT_FOUND');
  }

  if (existing.verificationStatus !== VerificationStatus.APPROVED) {
    const messages: Record<Exclude<VerificationStatus, 'APPROVED'>, { msg: string; code: string }> =
      {
        PENDING: {
          msg: 'Your profile is pending verification. Availability can only be changed after approval.',
          code: 'MASTER_NOT_APPROVED',
        },
        REJECTED: {
          msg: 'Your profile verification was rejected. You cannot change availability.',
          code: 'MASTER_REJECTED',
        },
        BLOCKED: {
          msg: 'Your master profile is blocked. You cannot change availability.',
          code: 'MASTER_BLOCKED',
        },
      };

    const statusInfo = messages[existing.verificationStatus];
    throw AppError.forbidden(statusInfo.msg, statusInfo.code);
  }

  const updated = await prisma.masterProfile.update({
    where: { id: existing.id },
    data: { isAvailable },
    select: ownMasterProfileSelect,
  });

  return serializeMaster(updated);
}
