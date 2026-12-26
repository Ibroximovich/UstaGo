import { OrderStatus, Prisma, VerificationStatus } from '@prisma/client';
import { prisma } from '../config/prisma';
import { AppError } from '../utils/appError';
import { CreateReviewInput, MasterReviewsQuery } from '../validators/review.validator';

export async function createReview(clientId: string, input: CreateReviewInput) {
  return prisma.$transaction(async (tx) => {
    const order = await tx.order.findUnique({
      where: { id: input.orderId },
      select: {
        id: true,
        clientId: true,
        status: true,
        selectedOffer: {
          select: {
            masterId: true,
          },
        },
        review: {
          select: { id: true },
        },
      },
    });

    if (!order) {
      throw AppError.notFound('Order not found', 'ORDER_NOT_FOUND');
    }

    if (order.clientId !== clientId) {
      throw AppError.forbidden('You can only review your own orders', 'FORBIDDEN');
    }

    if (order.status !== OrderStatus.COMPLETED) {
      throw AppError.conflict(
        `Reviews can only be submitted for COMPLETED orders (current status: ${order.status})`,
        'ORDER_NOT_COMPLETED',
      );
    }

    if (!order.selectedOffer) {
      throw AppError.conflict(
        'Cannot review an order without a selected master',
        'NO_SELECTED_MASTER',
      );
    }

    if (order.review) {
      throw AppError.conflict('A review already exists for this order', 'REVIEW_ALREADY_EXISTS');
    }

    const masterId = order.selectedOffer.masterId;

    const review = await tx.review.create({
      data: {
        orderId: order.id,
        clientId,
        masterId,
        rating: input.rating,
        comment: input.comment ?? null,
      },
      select: {
        id: true,
        orderId: true,
        clientId: true,
        masterId: true,
        rating: true,
        comment: true,
        createdAt: true,
      },
    });

    // Atomically recompute master's average rating and count inside the same transaction
    const aggregate = await tx.review.aggregate({
      where: { masterId },
      _avg: { rating: true },
      _count: { _all: true },
    });

    const ratingCount = aggregate._count._all;
    const ratingAvg = Number((aggregate._avg.rating ?? 0).toFixed(2));

    await tx.masterProfile.update({
      where: { id: masterId },
      data: {
        ratingAvg: new Prisma.Decimal(ratingAvg.toFixed(2)),
        ratingCount,
      },
    });

    return {
      review,
      masterRating: {
        masterId,
        ratingAvg,
        ratingCount,
      },
    };
  });
}

export async function listMasterReviews(masterId: string, query: MasterReviewsQuery) {
  const master = await prisma.masterProfile.findFirst({
    where: {
      id: masterId,
      verificationStatus: VerificationStatus.APPROVED,
      user: {
        isActive: true,
      },
    },
    select: {
      id: true,
      ratingAvg: true,
      ratingCount: true,
    },
  });

  if (!master) {
    throw AppError.notFound('Master profile not found', 'MASTER_NOT_FOUND');
  }

  const { page, limit } = query;
  const skip = (page - 1) * limit;

  const [reviews, total] = await prisma.$transaction([
    prisma.review.findMany({
      where: { masterId },
      select: {
        id: true,
        orderId: true,
        rating: true,
        comment: true,
        createdAt: true,
        client: {
          select: {
            id: true,
            fullName: true,
          },
        },
        order: {
          select: {
            id: true,
            title: true,
            category: {
              select: {
                id: true,
                name: true,
                slug: true,
              },
            },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
      skip,
      take: limit,
    }),
    prisma.review.count({ where: { masterId } }),
  ]);

  return {
    master: {
      id: master.id,
      ratingAvg: Number(master.ratingAvg),
      ratingCount: master.ratingCount,
    },
    items: reviews,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
}
