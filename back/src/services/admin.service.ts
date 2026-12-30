import { OrderStatus, Prisma, VerificationStatus } from '@prisma/client';
import { prisma } from '../config/prisma';
import { AppError } from '../utils/appError';
import {
  AdminListMastersQuery,
  AdminListOrdersQuery,
  AdminListUsersQuery,
} from '../validators/admin.validator';

import { expireOverdueOrders } from '../utils/orderExpiry';
import { profileAreas, orderArea, checkAreaFilter } from './areas.service';
import { reviewWindow } from './moderationNotice.service';

export async function listComplaints(page: number) {
  const limit = 20;
  const [rows, total] = await prisma.$transaction([
    prisma.complaint.findMany({
      orderBy: [{ status: 'asc' }, { createdAt: 'desc' }, { id: 'asc' }], skip: (page - 1) * limit, take: limit,
      include: { order: { select: {
        client: { select: { id: true, fullName: true } },
        selectedOffer: { select: { master: { select: { user: { select: { fullName: true } } } } } },
      } } },
    }),
    prisma.complaint.count(),
  ]);
  return {
    items: rows.map(({ order, ...item }) => ({
      ...item, client: order.client.fullName, master: order.selectedOffer?.master.user.fullName,
      fromClient: item.reporterId === order.client.id,
    })),
    pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
  };
}

export async function resolveComplaint(id: string, resolvedById: string, adminNote: string) {
  const result = await prisma.complaint.updateMany({
    where: { id, status: 'OPEN' }, data: { status: 'RESOLVED', resolvedById, resolvedAt: new Date(), adminNote },
  });
  if (!result.count) throw AppError.conflict('Ochiq shikoyat topilmadi.', 'COMPLAINT_NOT_OPEN');
}

export async function listMasters(query: AdminListMastersQuery) {
  const { status, search, page, limit } = query;
  const skip = (page - 1) * limit;

  const where: Prisma.MasterProfileWhereInput = {
    id: query.profileId,
    verificationStatus: status === 'OVERDUE' ? 'PENDING' : { not: 'DRAFT', ...(status && { equals: status }) },
    ...(status === 'OVERDUE' && { submittedAt: { lt: new Date(Date.now() - reviewWindow) } }),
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
        districts: true, ...profileAreas,
        portfolioImages: true,
        isAvailable: true,
        verificationStatus: true,
        revision: true, submittedAt: true, moderationReason: true, experienceProvided: true,
        decisions: {
          orderBy: { revision: 'desc' },
          include: { admin: { select: { id: true, fullName: true } } },
        },
        ratingAvg: true,
        ratingCount: true,
        createdAt: true,
        updatedAt: true,
        user: {
          select: {
            id: true,
            fullName: true, avatarUrl: true, phoneVerifiedAt: true,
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
      orderBy: [{ submittedAt: { sort: 'desc', nulls: 'last' } }, { id: 'asc' }],
      skip,
      take: limit,
    }),
    prisma.masterProfile.count({ where }),
  ]);

  return {
    items: masters.map((master) => ({
      ...master,
      overdue: master.verificationStatus === 'PENDING' && !!master.submittedAt && Date.now() - master.submittedAt.getTime() > reviewWindow,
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

export { verifyMaster } from './moderation.service';

export async function listOrders(query: AdminListOrdersQuery) {
  await expireOverdueOrders();
  const { status, categoryId, district, unansweredOnly, page, limit } = query;
  const skip = (page - 1) * limit;

  await checkAreaFilter(query);
  const where: Prisma.OrderWhereInput = {
    regionCode: query.regionCode, districtCode: query.districtCode,
    ...(status ? { status } : {}),
    ...(categoryId ? { categoryId } : {}),
    ...(district ? { district } : {}),
    ...(unansweredOnly ? { offers: { none: { status: { not: 'REJECTED' as const } } } } : {}),
  };

  const [orders, total] = await prisma.$transaction([
    prisma.order.findMany({
      where,
      select: {
        id: true, type: true,
        title: true,
        district: true, ...orderArea,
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
            offers: { where: { NOT: { status: 'REJECTED', order: { status: 'OPEN' } } } },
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

export async function listUsers({ search, role, hasMasterProfile, isActive, page, limit }: AdminListUsersQuery) {
  const phone = search?.replace(/[\s()+-]/g, '');
  const where: Prisma.UserWhereInput = {
    role, isActive,
    ...(hasMasterProfile !== undefined && {
      masterProfile: hasMasterProfile ? { isNot: null } : { is: null },
    }),
    ...(search && {
      OR: [
        { fullName: { contains: search, mode: 'insensitive' } },
        ...(phone && /^\d+$/.test(phone) ? [{ phone: { contains: phone } }] : []),
      ],
    }),
  };
  const [rows, total] = await prisma.$transaction([
    prisma.user.findMany({
      where, orderBy: [{ createdAt: 'desc' }, { id: 'asc' }], skip: (page - 1) * limit, take: limit,
      select: {
        id: true, fullName: true, phone: true, role: true, isActive: true, createdAt: true,
        phoneVerifiedAt: true,
        masterProfile: { select: { verificationStatus: true } },
        _count: { select: { orders: true } },
      },
    }),
    prisma.user.count({ where }),
  ], { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });
  return {
    items: rows.map(({ _count, phoneVerifiedAt, ...user }) => ({
      ...user, phoneVerified: !!phoneVerifiedAt, ordersCount: _count.orders,
    })),
    pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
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
  await expireOverdueOrders();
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
    DRAFT: 0,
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
