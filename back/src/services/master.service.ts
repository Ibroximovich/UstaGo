import { Prisma, VerificationStatus } from '@prisma/client';
import { prisma } from '../config/prisma';
import { AppError } from '../utils/appError';
import { ListMastersQuery, UpdateMasterAvailabilityInput, UpdateMasterProfileInput } from '../validators/master.validator';

import { profileAreas, checkAreaFilter, validateAreas } from './areas.service';
import { lockProfile, validName } from './moderation.service';

const completed = { select: { offers: { where: { selectedForOrder: { status: 'COMPLETED' } } } } } as const;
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
  districts: true, ...profileAreas,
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
  _count: completed,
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
  submittedAt: true, moderationReason: true, revision: true, experienceProvided: true,
  _count: completed, reviews: publicMasterDetailSelect.reviews,
  id: true,
  userId: true,
  bio: true,
  experienceYears: true,
  districts: true, ...profileAreas,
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
      phoneVerifiedAt: true,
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
    ...('_count' in master && { completedCount: (master._count as { offers: number }).offers }),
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

  await checkAreaFilter(query);
  if (query.regionCode) where.regionCode = query.regionCode;
  if (query.districtCode) where.serviceAreas = { some: { districtCode: query.districtCode } };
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
      { region: { name: { contains: search, mode: 'insensitive' } } },
      { serviceAreas: { some: { district: { name: { contains: search, mode: 'insensitive' } } } } },
      { categories: { some: { category: { isActive: true, name: { contains: search, mode: 'insensitive' } } } } },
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
  const updated = await prisma.$transaction(tx => applyProfileEdit(tx, userId, input));
  return serializeMaster(updated);
}

// Both the client and master editors write the same name and avatar.
export async function applyProfileEdit(tx: Prisma.TransactionClient, userId: string, input: UpdateMasterProfileInput) {
  const existing = await lockProfile(tx, userId);
  const status = existing.verificationStatus;
  const identityChanged = (input.fullName !== undefined && input.fullName !== existing.user.fullName)
    || (input.avatarUrl !== undefined && input.avatarUrl !== existing.user.avatarUrl);
  const categoriesChanged = input.categoryIds !== undefined &&
    (input.categoryIds.length !== existing.categories.length ||
      existing.categories.some(c => !input.categoryIds!.includes(c.categoryId)));
  if (status === 'PENDING') throw AppError.conflict('Tekshiruv tugaguncha profilni tahrirlab bo‘lmaydi.', 'UNDER_REVIEW');
  if (status === 'BLOCKED') throw AppError.forbidden('Usta profili bloklangan.', 'MASTER_BLOCKED');
  const recheck = status === 'APPROVED' && (identityChanged || categoriesChanged);
  if (status === 'APPROVED') {
    if ((input.fullName !== undefined && !validName(input.fullName)) || input.avatarUrl === null ||
        input.categoryIds?.length === 0 || input.districtCodes?.length === 0 ||
        (input.bio !== undefined && !input.bio?.trim()) || input.experienceYears === null) {
      throw AppError.badRequest('Majburiy ma’lumotni olib tashlab bo‘lmaydi.', undefined, 'PROFILE_INCOMPLETE');
    }
    if (recheck && await tx.offer.count({ where: {
      masterId: existing.id, selectedForOrder: { status: 'MATCHED' },
    } })) throw AppError.conflict('Avval tanlangan buyurtmani yakunlang.', 'ACTIVE_MATCH');
  }
  if (categoriesChanged && input.categoryIds !== undefined) {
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

  if (identityChanged) {
    await tx.user.update({
      where: { id: userId },
      data: { avatarUrl: input.avatarUrl, fullName: input.fullName },
    });
  }

  const updateData: Prisma.MasterProfileUpdateInput = {};
  if (recheck) {
    updateData.verificationStatus = 'DRAFT';
    updateData.submittedAt = null;
    updateData.moderationReason = null;
    updateData.isAvailable = false;
    updateData.revision = { increment: 1 };
  }
  if (input.bio !== undefined) updateData.bio = input.bio;
  if (input.experienceYears !== undefined) {
    updateData.experienceYears = input.experienceYears ?? 0;
    updateData.experienceProvided = input.experienceYears !== null;
  }
  if (input.regionCode && input.districtCodes) {
    const areas = await validateAreas(tx, input.regionCode, input.districtCodes);
    await tx.masterServiceArea.deleteMany({ where: { masterId: existing.id } });
    await tx.masterProfile.update({
      where: { id: existing.id }, data: { regionCode: input.regionCode, districts: areas.map(d=>d.name) },
    });
    await tx.masterServiceArea.createMany({ data: areas.map(d => ({
      masterId: existing.id, districtCode: d.code, regionCode: d.regionCode,
    })) });
  }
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
}

export async function updateMyAvailability(userId: string, input: UpdateMasterAvailabilityInput) {
  const { isAvailable, locationLat, locationLng } = input;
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
        DRAFT: { msg: 'Profil hali tasdiqlanmagan.', code: 'MASTER_NOT_APPROVED' },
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
    where: { id: existing.id, verificationStatus: 'APPROVED' },
    // A new availability period or a denied refresh must not reuse a stale fix.
    data: {
      isAvailable,
      locationLat: isAvailable ? locationLat ?? null : null,
      locationLng: isAvailable ? locationLng ?? null : null,
    },
    select: ownMasterProfileSelect,
  });

  return serializeMaster(updated);
}
