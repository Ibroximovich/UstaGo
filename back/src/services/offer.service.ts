import { OfferStatus, OrderStatus, Prisma, VerificationStatus } from '@prisma/client';
import { prisma } from '../config/prisma';
import { AppError } from '../utils/appError';
import { CreateOfferInput, MyOffersQuery } from '../validators/offer.validator';

interface LockedOrderForOffer {
  id: string;
  status: OrderStatus;
  expires_at: Date;
  max_offers: number;
}

function ensureApprovedMaster(status: VerificationStatus): void {
  if (status === VerificationStatus.APPROVED) {
    return;
  }

  const map: Record<Exclude<VerificationStatus, 'APPROVED'>, { msg: string; code: string }> = {
    PENDING: {
      msg: 'Your master profile is pending verification. Only approved masters can submit offers.',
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

export async function createOffer(orderId: string, userId: string, input: CreateOfferInput) {
  const masterProfile = await prisma.masterProfile.findUnique({
    where: { userId },
    select: {
      id: true,
      verificationStatus: true,
    },
  });

  if (!masterProfile) {
    throw AppError.notFound('Master profile not found for this account', 'MASTER_PROFILE_NOT_FOUND');
  }

  ensureApprovedMaster(masterProfile.verificationStatus);

  const created = await prisma.$transaction(async (tx) => {
    // Row-level lock guarantees atomic enforcement of maxOffers (prevents 5th/6th offer race condition)
    const lockedRows = await tx.$queryRaw<LockedOrderForOffer[]>`
      SELECT id, status, expires_at, max_offers
      FROM orders
      WHERE id = ${orderId}::uuid
      FOR UPDATE
    `;

    const order = lockedRows[0];

    if (!order) {
      throw AppError.notFound('Order not found', 'ORDER_NOT_FOUND');
    }

    if (order.status === OrderStatus.OPEN && order.expires_at <= new Date()) {
      await tx.order.update({
        where: { id: orderId },
        data: { status: OrderStatus.EXPIRED },
      });
      throw AppError.conflict('This order has already expired', 'ORDER_EXPIRED');
    }

    if (order.status !== OrderStatus.OPEN) {
      throw AppError.conflict(
        `Cannot submit an offer when order status is ${order.status}`,
        'ORDER_NOT_OPEN',
      );
    }

    const existingOffer = await tx.offer.findUnique({
      where: {
        orderId_masterId: {
          orderId,
          masterId: masterProfile.id,
        },
      },
      select: { id: true },
    });

    if (existingOffer) {
      throw AppError.conflict(
        'You have already submitted an offer for this order',
        'OFFER_ALREADY_EXISTS',
      );
    }

    const offersCount = await tx.offer.count({
      where: { orderId },
    });

    if (offersCount >= order.max_offers) {
      throw AppError.conflict(
        `This order has reached the maximum limit of ${order.max_offers} offers`,
        'MAX_OFFERS_REACHED',
      );
    }

    return tx.offer.create({
      data: {
        orderId,
        masterId: masterProfile.id,
        proposedPrice: new Prisma.Decimal(input.proposedPrice.toFixed(2)),
        estimatedArrival: input.estimatedArrival,
        comment: input.comment ?? null,
        status: OfferStatus.PENDING,
      },
      select: {
        id: true,
        orderId: true,
        masterId: true,
        proposedPrice: true,
        estimatedArrival: true,
        comment: true,
        status: true,
        createdAt: true,
      },
    });
  });

  return {
    ...created,
    proposedPrice: Number(created.proposedPrice),
  };
}

export async function listMyOffers(userId: string, query: MyOffersQuery) {
  const masterProfile = await prisma.masterProfile.findUnique({
    where: { userId },
    select: { id: true },
  });

  if (!masterProfile) {
    throw AppError.notFound('Master profile not found for this account', 'MASTER_PROFILE_NOT_FOUND');
  }

  const { status, page, limit } = query;
  const skip = (page - 1) * limit;

  const where: Prisma.OfferWhereInput = {
    masterId: masterProfile.id,
    ...(status ? { status } : {}),
  };

  const [offers, total] = await prisma.$transaction([
    prisma.offer.findMany({
      where,
      select: {
        id: true,
        orderId: true,
        proposedPrice: true,
        estimatedArrival: true,
        comment: true,
        status: true,
        createdAt: true,
        order: {
          select: {
            id: true,
            title: true,
            district: true,
            preferredTime: true,
            status: true,
            expiresAt: true,
            selectedOfferId: true,
            category: {
              select: {
                id: true,
                name: true,
                slug: true,
                icon: true,
              },
            },
            client: {
              select: {
                id: true,
                fullName: true,
                phone: true,
              },
            },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
      skip,
      take: limit,
    }),
    prisma.offer.count({ where }),
  ]);

  return {
    items: offers.map((offer) => {
      const canSeeClientPhone =
        offer.order.status === OrderStatus.MATCHED &&
        offer.status === OfferStatus.ACCEPTED &&
        offer.order.selectedOfferId === offer.id;

      return {
        ...offer,
        proposedPrice: Number(offer.proposedPrice),
        order: {
          ...offer.order,
          client: {
            id: offer.order.client.id,
            fullName: offer.order.client.fullName,
            ...(canSeeClientPhone ? { phone: offer.order.client.phone } : {}),
          },
        },
      };
    }),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
}

export async function withdrawOffer(offerId: string, userId: string) {
  const masterProfile = await prisma.masterProfile.findUnique({
    where: { userId },
    select: { id: true },
  });

  if (!masterProfile) {
    throw AppError.notFound('Master profile not found for this account', 'MASTER_PROFILE_NOT_FOUND');
  }

  return prisma.$transaction(async (tx) => {
    const offer = await tx.offer.findUnique({
      where: { id: offerId },
      select: {
        id: true,
        masterId: true,
        status: true,
      },
    });

    if (!offer) {
      throw AppError.notFound('Offer not found', 'OFFER_NOT_FOUND');
    }

    if (offer.masterId !== masterProfile.id) {
      throw AppError.forbidden('You can only withdraw your own offers', 'FORBIDDEN');
    }

    if (offer.status !== OfferStatus.PENDING) {
      throw AppError.conflict(
        `Only PENDING offers can be withdrawn (current status: ${offer.status})`,
        'OFFER_NOT_WITHDRAWABLE',
      );
    }

    await tx.offer.delete({
      where: { id: offerId },
    });

    return { id: offerId };
  });
}
