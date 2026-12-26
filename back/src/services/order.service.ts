import {
  OfferStatus,
  OrderStatus,
  PreferredTime,
  Prisma,
  UserRole,
  VerificationStatus,
} from '@prisma/client';
import { prisma } from '../config/prisma';
import { AuthenticatedUser } from '../types/express';
import { AppError } from '../utils/appError';
import { expireOverdueOrders } from '../utils/orderExpiry';
import {
  CreateOrderInput,
  MyOrdersQuery,
  OrderFeedQuery,
} from '../validators/order.validator';

const DEFAULT_MAX_OFFERS = 5;

const DEFAULT_TTL_HOURS: Record<PreferredTime, number> = {
  NOW: 4,
  TODAY: 12,
  TOMORROW: 24,
};

const categorySelect = {
  id: true,
  name: true,
  slug: true,
  icon: true,
} as const;

const masterSummarySelect = {
  id: true,
  bio: true,
  experienceYears: true,
  districts: true,
  isAvailable: true,
  ratingAvg: true,
  ratingCount: true,
  user: {
    select: {
      id: true,
      fullName: true,
    },
  },
} as const;

function resolveExpiresAt(input: CreateOrderInput): Date {
  if (input.expiresAt) {
    return new Date(input.expiresAt);
  }
  const hours = input.expiresInHours ?? DEFAULT_TTL_HOURS[input.preferredTime];
  return new Date(Date.now() + hours * 60 * 60 * 1000);
}

function serializeOffer<
  T extends {
    proposedPrice: Prisma.Decimal;
    master?: { ratingAvg: Prisma.Decimal } | null;
  },
>(offer: T) {
  return {
    ...offer,
    proposedPrice: Number(offer.proposedPrice),
    ...(offer.master
      ? {
          master: {
            ...offer.master,
            ratingAvg: Number(offer.master.ratingAvg),
          },
        }
      : {}),
  };
}

function ensureApprovedMaster(status: VerificationStatus): void {
  if (status === VerificationStatus.APPROVED) {
    return;
  }

  const map: Record<Exclude<VerificationStatus, 'APPROVED'>, { msg: string; code: string }> = {
    PENDING: {
      msg: 'Your master profile is pending verification.',
      code: 'MASTER_NOT_APPROVED',
    },
    REJECTED: {
      msg: 'Your master profile verification was rejected.',
      code: 'MASTER_REJECTED',
    },
    BLOCKED: {
      msg: 'Your master profile has been blocked.',
      code: 'MASTER_BLOCKED',
    },
  };

  throw AppError.forbidden(map[status].msg, map[status].code);
}

export async function createOrder(clientId: string, input: CreateOrderInput) {
  const category = await prisma.category.findFirst({
    where: {
      id: input.categoryId,
      isActive: true,
    },
    select: { id: true },
  });

  if (!category) {
    throw AppError.badRequest(
      'Selected category does not exist or is inactive',
      undefined,
      'INVALID_CATEGORY',
    );
  }

  const order = await prisma.order.create({
    data: {
      clientId,
      categoryId: input.categoryId,
      title: input.title,
      description: input.description,
      images: input.images,
      district: input.district,
      locationLat: input.locationLat ?? null,
      locationLng: input.locationLng ?? null,
      preferredTime: input.preferredTime,
      status: OrderStatus.OPEN,
      maxOffers: DEFAULT_MAX_OFFERS,
      expiresAt: resolveExpiresAt(input),
    },
    include: {
      category: { select: categorySelect },
      _count: { select: { offers: true } },
    },
  });

  return {
    ...order,
    offersCount: order._count.offers,
  };
}

export async function listMyOrders(clientId: string, query: MyOrdersQuery) {
  await expireOverdueOrders();

  const { status, page, limit } = query;
  const skip = (page - 1) * limit;

  const where: Prisma.OrderWhereInput = {
    clientId,
    ...(status ? { status } : {}),
  };

  const [orders, total] = await prisma.$transaction([
    prisma.order.findMany({
      where,
      select: {
        id: true,
        title: true,
        description: true,
        images: true,
        district: true,
        locationLat: true,
        locationLng: true,
        preferredTime: true,
        status: true,
        maxOffers: true,
        selectedOfferId: true,
        expiresAt: true,
        createdAt: true,
        updatedAt: true,
        category: { select: categorySelect },
        selectedOffer: {
          select: {
            id: true,
            proposedPrice: true,
            estimatedArrival: true,
            status: true,
            master: { select: masterSummarySelect },
          },
        },
        _count: { select: { offers: true } },
      },
      orderBy: { createdAt: 'desc' },
      skip,
      take: limit,
    }),
    prisma.order.count({ where }),
  ]);

  return {
    items: orders.map((order) => ({
      ...order,
      offersCount: order._count.offers,
      selectedOffer: order.selectedOffer ? serializeOffer(order.selectedOffer) : null,
    })),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
}

export async function getOrdersFeed(userId: string, query: OrderFeedQuery) {
  await expireOverdueOrders();

  const masterProfile = await prisma.masterProfile.findUnique({
    where: { userId },
    select: {
      id: true,
      verificationStatus: true,
      categories: {
        where: { category: { isActive: true } },
        select: { categoryId: true },
      },
    },
  });

  if (!masterProfile) {
    throw AppError.notFound('Master profile not found for this account', 'MASTER_PROFILE_NOT_FOUND');
  }

  ensureApprovedMaster(masterProfile.verificationStatus);

  const { district, categoryId, page, limit } = query;
  const masterCategoryIds = masterProfile.categories.map((entry) => entry.categoryId);

  if (
    masterCategoryIds.length === 0 ||
    (categoryId && !masterCategoryIds.includes(categoryId))
  ) {
    return {
      items: [],
      pagination: {
        page,
        limit,
        total: 0,
        totalPages: 0,
      },
    };
  }

  const now = new Date();
  const where: Prisma.OrderWhereInput = {
    status: OrderStatus.OPEN,
    expiresAt: { gt: now },
    categoryId: categoryId ?? { in: masterCategoryIds },
    ...(district ? { district } : {}),
  };

  const skip = (page - 1) * limit;

  const [orders, total] = await prisma.$transaction([
    prisma.order.findMany({
      where,
      select: {
        id: true,
        title: true,
        description: true,
        images: true,
        district: true,
        locationLat: true,
        locationLng: true,
        preferredTime: true,
        status: true,
        maxOffers: true,
        expiresAt: true,
        createdAt: true,
        category: { select: categorySelect },
        // Privacy: client.phone is intentionally excluded from the feed
        client: {
          select: {
            id: true,
            fullName: true,
          },
        },
        _count: { select: { offers: true } },
        offers: {
          where: { masterId: masterProfile.id },
          select: {
            id: true,
            proposedPrice: true,
            estimatedArrival: true,
            status: true,
            createdAt: true,
          },
          take: 1,
        },
      },
      orderBy: [{ preferredTime: 'asc' }, { createdAt: 'desc' }],
      skip,
      take: limit,
    }),
    prisma.order.count({ where }),
  ]);

  return {
    items: orders.map((order) => ({
      id: order.id,
      title: order.title,
      description: order.description,
      images: order.images,
      district: order.district,
      locationLat: order.locationLat,
      locationLng: order.locationLng,
      preferredTime: order.preferredTime,
      status: order.status,
      maxOffers: order.maxOffers,
      offersCount: order._count.offers,
      expiresAt: order.expiresAt,
      createdAt: order.createdAt,
      category: order.category,
      client: order.client,
      myOffer: order.offers[0] ? serializeOffer(order.offers[0]) : null,
    })),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
}

export async function getOrderById(orderId: string, user: AuthenticatedUser) {
  await prisma.order.updateMany({
    where: {
      id: orderId,
      status: OrderStatus.OPEN,
      expiresAt: { lte: new Date() },
    },
    data: { status: OrderStatus.EXPIRED },
  });

  const order = await prisma.order.findUnique({
    where: { id: orderId },
    select: {
      id: true,
      clientId: true,
      categoryId: true,
      title: true,
      description: true,
      images: true,
      district: true,
      locationLat: true,
      locationLng: true,
      preferredTime: true,
      status: true,
      maxOffers: true,
      selectedOfferId: true,
      expiresAt: true,
      createdAt: true,
      updatedAt: true,
      category: { select: categorySelect },
      client: {
        select: {
          id: true,
          fullName: true,
          phone: true,
        },
      },
      selectedOffer: {
        select: {
          id: true,
          masterId: true,
          proposedPrice: true,
          estimatedArrival: true,
          comment: true,
          status: true,
          createdAt: true,
          master: { select: masterSummarySelect },
        },
      },
      offers: {
        select: {
          id: true,
          masterId: true,
          proposedPrice: true,
          estimatedArrival: true,
          comment: true,
          status: true,
          createdAt: true,
          master: { select: masterSummarySelect },
        },
        orderBy: { createdAt: 'desc' },
      },
    },
  });

  if (!order) {
    throw AppError.notFound('Order not found', 'ORDER_NOT_FOUND');
  }

  const isAdmin = user.role === UserRole.ADMIN;
  const isOwner = user.role === UserRole.CLIENT && order.clientId === user.id;

  if (isAdmin || isOwner) {
    return {
      ...order,
      offersCount: order.offers.length,
      selectedOffer: order.selectedOffer ? serializeOffer(order.selectedOffer) : null,
      offers: order.offers.map(serializeOffer),
    };
  }

  if (user.role === UserRole.MASTER) {
    const masterProfile = await prisma.masterProfile.findUnique({
      where: { userId: user.id },
      select: { id: true },
    });

    if (!masterProfile) {
      throw AppError.forbidden('Access denied to this order', 'FORBIDDEN');
    }

    const myOffer = order.offers.find((offer) => offer.masterId === masterProfile.id);
    const isSelectedMaster = order.selectedOffer?.masterId === masterProfile.id;

    if (!myOffer && !isSelectedMaster) {
      throw AppError.forbidden('Access denied to this order', 'FORBIDDEN');
    }

    const canSeeClientPhone = order.status === OrderStatus.MATCHED && isSelectedMaster;

    return {
      ...order,
      offersCount: order.offers.length,
      client: {
        id: order.client.id,
        fullName: order.client.fullName,
        ...(canSeeClientPhone ? { phone: order.client.phone } : {}),
      },
      selectedOffer: isSelectedMaster && order.selectedOffer
        ? serializeOffer(order.selectedOffer)
        : null,
      // Masters only see their own offer (competitors' offers stay private)
      offers: myOffer ? [serializeOffer(myOffer)] : [],
    };
  }

  throw AppError.forbidden('Access denied to this order', 'FORBIDDEN');
}

export async function closeOrder(
  orderId: string,
  clientId: string,
  targetStatus: 'CANCELLED' | 'COMPLETED',
) {
  return prisma.$transaction(async (tx) => {
    const order = await tx.order.findUnique({
      where: { id: orderId },
      select: {
        id: true,
        clientId: true,
        status: true,
        expiresAt: true,
      },
    });

    if (!order) {
      throw AppError.notFound('Order not found', 'ORDER_NOT_FOUND');
    }

    if (order.clientId !== clientId) {
      throw AppError.forbidden('You can only close your own orders', 'FORBIDDEN');
    }

    if (order.status === OrderStatus.OPEN && order.expiresAt <= new Date()) {
      await tx.order.update({
        where: { id: orderId },
        data: { status: OrderStatus.EXPIRED },
      });
      throw AppError.conflict('This order has already expired', 'ORDER_EXPIRED');
    }

    const allowedFromStatuses: OrderStatus[] =
      targetStatus === 'COMPLETED'
        ? [OrderStatus.MATCHED]
        : [OrderStatus.OPEN, OrderStatus.MATCHED];

    if (!allowedFromStatuses.includes(order.status)) {
      throw AppError.conflict(
        `Cannot change order status from ${order.status} to ${targetStatus}`,
        'INVALID_ORDER_STATUS_TRANSITION',
      );
    }

    // Atomic conditional update to prevent concurrent status overwrite
    const updatedCount = await tx.order.updateMany({
      where: {
        id: orderId,
        status: order.status,
      },
      data: {
        status: targetStatus,
      },
    });

    if (updatedCount.count === 0) {
      throw AppError.conflict(
        'Order status was changed concurrently. Please refresh and try again.',
        'ORDER_STATUS_CONFLICT',
      );
    }

    return tx.order.findUniqueOrThrow({
      where: { id: orderId },
      include: {
        category: { select: categorySelect },
        _count: { select: { offers: true } },
      },
    });
  });
}

interface LockedOrderForMatch {
  id: string;
  client_id: string;
  status: OrderStatus;
  expires_at: Date;
}

export async function confirmMatch(orderId: string, clientId: string, offerId: string) {
  return prisma.$transaction(async (tx) => {
    // Row-level lock prevents concurrent double-matching / race with expiry or closing
    const lockedRows = await tx.$queryRaw<LockedOrderForMatch[]>`
      SELECT id, client_id, status, expires_at
      FROM orders
      WHERE id = ${orderId}::uuid
      FOR UPDATE
    `;

    const lockedOrder = lockedRows[0];

    if (!lockedOrder) {
      throw AppError.notFound('Order not found', 'ORDER_NOT_FOUND');
    }

    if (lockedOrder.client_id !== clientId) {
      throw AppError.forbidden('You can only confirm a match for your own order', 'FORBIDDEN');
    }

    if (lockedOrder.status === OrderStatus.OPEN && lockedOrder.expires_at <= new Date()) {
      await tx.order.update({
        where: { id: orderId },
        data: { status: OrderStatus.EXPIRED },
      });
      throw AppError.conflict('This order has already expired', 'ORDER_EXPIRED');
    }

    if (lockedOrder.status !== OrderStatus.OPEN) {
      throw AppError.conflict(
        `Cannot confirm a match when order status is ${lockedOrder.status}`,
        'ORDER_NOT_OPEN',
      );
    }

    const targetOffer = await tx.offer.findFirst({
      where: {
        id: offerId,
        orderId,
      },
      select: {
        id: true,
        status: true,
      },
    });

    if (!targetOffer) {
      throw AppError.notFound('Offer not found for this order', 'OFFER_NOT_FOUND');
    }

    if (targetOffer.status !== OfferStatus.PENDING) {
      throw AppError.conflict(
        `Only PENDING offers can be accepted (current status: ${targetOffer.status})`,
        'OFFER_NOT_PENDING',
      );
    }

    await tx.offer.update({
      where: { id: offerId },
      data: { status: OfferStatus.ACCEPTED },
    });

    await tx.offer.updateMany({
      where: {
        orderId,
        id: { not: offerId },
        status: OfferStatus.PENDING,
      },
      data: { status: OfferStatus.REJECTED },
    });

    const updatedOrder = await tx.order.update({
      where: { id: orderId },
      data: {
        status: OrderStatus.MATCHED,
        selectedOfferId: offerId,
      },
      include: {
        category: { select: categorySelect },
        client: {
          select: {
            id: true,
            fullName: true,
            phone: true,
          },
        },
        selectedOffer: {
          select: {
            id: true,
            masterId: true,
            proposedPrice: true,
            estimatedArrival: true,
            comment: true,
            status: true,
            createdAt: true,
            master: { select: masterSummarySelect },
          },
        },
        _count: { select: { offers: true } },
      },
    });

    return {
      ...updatedOrder,
      offersCount: updatedOrder._count.offers,
      selectedOffer: updatedOrder.selectedOffer
        ? serializeOffer(updatedOrder.selectedOffer)
        : null,
    };
  });
}
