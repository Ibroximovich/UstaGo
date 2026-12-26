import { OrderStatus, Prisma, VerificationStatus } from '@prisma/client';
import { prisma } from '../config/prisma';
import { AppError } from '../utils/appError';
import {
  AdminListMastersQuery,
  AdminListOrdersQuery,
  VerifyMasterInput,
} from '../validators/admin.validator';

export async function listMasters(query: AdminListMastersQuery) {
  const { status, search, page, limit } = query;
  const skip = (page - 1) * limit;

  const where: Prisma.MasterProfileWhereInput = {
    ...(status ? { verificationStatus: status } : {}),
    ...(search
      ? {
          OR: [
            { user: { fullName: { contains: search, mode: 'insensitive' } } },
            { user: { phone: { contains: search, mode: 'insensitive' } } },
          ],
        }
      : {}),
  };

  const [masters, total] = await prisma.$transaction([
    prisma.masterProfile.findMany({
      where,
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
        user: {
          select: {
            id: true,
            fullName: true,
            phone: true,
            role: true,
            telegramId: true,
            isActive: true,
            createdAt: true,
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
        _count: {
          select: {
            offers: true,
            reviews: true,
          },
        },
      },
      orderBy: [{ createdAt: 'desc' }],
      skip,
      take: limit,
    }),
    prisma.masterProfile.count({ where }),
  ]);

  return {
    items: masters.map((master) => ({
      ...master,
      ratingAvg: Number(master.ratingAvg),
      categories: master.categories.map((entry) => entry.category),
      offersCount: master._count.offers,
      reviewsCount: master._count.reviews,
    })),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
}

export async function verifyMaster(masterProfileId: string, input: VerifyMasterInput) {
  const existing = await prisma.masterProfile.findUnique({
    where: { id: masterProfileId },
    select: {
      id: true,
      verificationStatus: true,
      isAvailable: true,
    },
  });

  if (!existing) {
    throw AppError.notFound('Master profile not found', 'MASTER_PROFILE_NOT_FOUND');
  }

  const updateData: Prisma.MasterProfileUpdateInput = {
    verificationStatus: input.status,
    ...(input.status === VerificationStatus.BLOCKED ? { isAvailable: false } : {}),
  };

  const updated = await prisma.masterProfile.update({
    where: { id: masterProfileId },
    data: updateData,
    select: {
      id: true,
      userId: true,
      isAvailable: true,
      verificationStatus: true,
      ratingAvg: true,
      ratingCount: true,
      updatedAt: true,
      user: {
        select: {
          id: true,
          fullName: true,
          phone: true,
          isActive: true,
        },
      },
    },
  });

  return {
    master: {
      ...updated,
      ratingAvg: Number(updated.ratingAvg),
    },
    previousStatus: existing.verificationStatus,
    ...(input.reason ? { reason: input.reason } : {}),
  };
}

export async function listOrders(query: AdminListOrdersQuery) {
  const { status, categoryId, district, unansweredOnly, page, limit } = query;
  const skip = (page - 1) * limit;

  const where: Prisma.OrderWhereInput = {
    ...(status ? { status } : {}),
    ...(categoryId ? { categoryId } : {}),
    ...(district ? { district } : {}),
    ...(unansweredOnly ? { offers: { none: {} } } : {}),
  };

  const [orders, total] = await prisma.$transaction([
    prisma.order.findMany({
      where,
      select: {
        id: true,
        title: true,
        district: true,
        preferredTime: true,
        status: true,
        maxOffers: true,
        selectedOfferId: true,
        expiresAt: true,
        createdAt: true,
        updatedAt: true,
        category: {
          select: {
            id: true,
            name: true,
            slug: true,
          },
        },
        client: {
          select: {
            id: true,
            fullName: true,
            phone: true,
            isActive: true,
          },
        },
        selectedOffer: {
          select: {
            id: true,
            proposedPrice: true,
            status: true,
            master: {
              select: {
                id: true,
                user: {
                  select: {
                    id: true,
                    fullName: true,
                    phone: true,
                  },
                },
              },
            },
          },
        },
        _count: {
          select: {
            offers: true,
          },
        },
      },
      orderBy: [{ createdAt: 'desc' }],
      skip,
      take: limit,
    }),
    prisma.order.count({ where }),
  ]);

  return {
    items: orders.map((order) => ({
      ...order,
      offersCount: order._count.offers,
      selectedOffer: order.selectedOffer
        ? {
            ...order.selectedOffer,
            proposedPrice: Number(order.selectedOffer.proposedPrice),
          }
        : null,
    })),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
}

export async function updateUserStatus(
  targetUserId: string,
  adminUserId: string,
  isActive: boolean,
) {
  if (targetUserId === adminUserId && !isActive) {
    throw AppError.badRequest(
      'Administrators cannot deactivate their own account',
      undefined,
      'CANNOT_DEACTIVATE_SELF',
    );
  }

  const existing = await prisma.user.findUnique({
    where: { id: targetUserId },
    select: {
      id: true,
      isActive: true,
    },
  });

  if (!existing) {
    throw AppError.notFound('User not found', 'USER_NOT_FOUND');
  }

  return prisma.user.update({
    where: { id: targetUserId },
    data: { isActive },
    select: {
      id: true,
      fullName: true,
      phone: true,
      role: true,
      isActive: true,
      updatedAt: true,
    },
  });
}

export async function getStats() {
  const [usersCount, masterGroups, orderGroups, reviewsCount] = await Promise.all([
    prisma.user.count(),
    prisma.masterProfile.groupBy({
      by: ['verificationStatus'],
      orderBy: { verificationStatus: 'asc' },
      _count: { _all: true },
    }),
    prisma.order.groupBy({
      by: ['status'],
      orderBy: { status: 'asc' },
      _count: { _all: true },
    }),
    prisma.review.count(),
  ]);

  const mastersByStatus: Record<VerificationStatus, number> = {
    PENDING: 0,
    APPROVED: 0,
    REJECTED: 0,
    BLOCKED: 0,
  };
  for (const row of masterGroups) {
    mastersByStatus[row.verificationStatus] = row._count._all;
  }

  const ordersByStatus: Record<OrderStatus, number> = {
    OPEN: 0,
    MATCHED: 0,
    COMPLETED: 0,
    EXPIRED: 0,
    CANCELLED: 0,
  };
  for (const row of orderGroups) {
    ordersByStatus[row.status] = row._count._all;
  }

  return {
    usersCount,
    mastersByStatus,
    ordersByStatus,
    reviewsCount,
  };
}
