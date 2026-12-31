import { appointmentText, future } from '../utils/appointment';
import { OfferStatus, OrderStatus, Prisma, VerificationStatus } from '@prisma/client';
import { prisma } from '../config/prisma';
import { AppError } from '../utils/appError';
import { queueDirectEnd, queueOfferSummary } from './orderNotice.service';
import { matchesOpenOrder } from '../utils/orderMatching';
import { expireOverdueOrders, orderTransaction } from '../utils/orderExpiry';
import { canSeeOrderContact, contactMasterSelect } from '../utils/orderContact';
import { CreateOfferInput, MyOffersQuery } from '../validators/offer.validator';

interface LockedOrderForOffer {
  id: string;
  preferred_time: string;
  created_at: Date;
  client_id: string;
  category_id: string;
  status: OrderStatus;
  expires_at: Date;
  max_offers: number;
  target_master_id: string | null;
}

function ensureApprovedMaster(status: VerificationStatus): void {
  if (status === VerificationStatus.APPROVED) {
    return;
  }

  const map: Record<Exclude<VerificationStatus, 'APPROVED'>, { msg: string; code: string }> = {
    DRAFT: { msg: 'Avval arizani yuboring.', code: 'MASTER_NOT_APPROVED' },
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

  const created = await orderTransaction(async (tx) => {
    // Row-level lock guarantees atomic enforcement of maxOffers (prevents 5th/6th offer race condition)
    const lockedRows = await tx.$queryRaw<LockedOrderForOffer[]>`
      SELECT id, preferred_time, created_at, client_id, status, expires_at, max_offers, category_id, target_master_id
      FROM orders
      WHERE id = ${orderId}::uuid
      FOR UPDATE
    `;

    const order = lockedRows[0];

    if (!order) {
      throw AppError.notFound('Order not found', 'ORDER_NOT_FOUND');
    }

    if (order.target_master_id && order.target_master_id !== masterProfile.id) {
      throw AppError.forbidden('Bu shaxsiy so‘rov sizga tegishli emas.', 'FORBIDDEN');
    }
    if (order.client_id === userId) {
      throw AppError.forbidden('O‘z e’loningizga taklif yubora olmaysiz.', 'SELF_OFFER');
    }

    if (order.status === OrderStatus.OPEN && order.expires_at <= new Date()) {
      await expireOverdueOrders(tx, orderId);
      return null; // commit EXPIRED before returning the conflict
    }

    if (order.status !== OrderStatus.OPEN) {
      throw AppError.conflict(
        `Cannot submit an offer when order status is ${order.status}`,
        'ORDER_NOT_OPEN',
      );
    }

    const [ready] = await tx.$queryRaw<{ id: string }[]>`
      SELECT mp.id FROM master_profiles mp JOIN users u ON u.id = mp.user_id
      WHERE mp.id=${masterProfile.id}::uuid AND u.id=${userId}::uuid AND u.is_active
        AND mp.verification_status='APPROVED' AND mp.is_available FOR SHARE OF u, mp
    `;
    if (!ready) throw AppError.forbidden('Taklif berish uchun «Bo‘shman» holatini yoqing.', 'MASTER_UNAVAILABLE');

    const [specialty] = await tx.$queryRaw<{ id: string }[]>`
      SELECT c.id FROM master_categories mc JOIN categories c ON c.id=mc.category_id
      WHERE mc.master_profile_id=${masterProfile.id}::uuid AND c.id=${order.category_id}::uuid
        AND c.is_active FOR SHARE OF mc, c
    `;
    if (!specialty) throw AppError.forbidden(
      'Buyurtma kategoriyasi faol mutaxassisliklaringizga mos emas.', 'MASTER_CATEGORY_MISMATCH',
    );

    // The order, profile and specialty rows stay locked while applying the feed rule.
    if (!await matchesOpenOrder(tx, userId, orderId)) {
      if (await expireOverdueOrders(tx, orderId)) return null;
      throw AppError.forbidden('Buyurtma xizmat hududingizdan tashqarida.', 'OUTSIDE_SERVICE_AREA');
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
      where: { orderId, status: 'PENDING' },
    });

    if (offersCount >= order.max_offers) {
      throw AppError.conflict(
        `This order has reached the maximum limit of ${order.max_offers} offers`,
        'MAX_OFFERS_REACHED',
      );
    }

    if (order.expires_at <= new Date()) {
      await expireOverdueOrders(tx, orderId);
      return null;
    }
    const immediate = order.preferred_time === 'NOW';
    if (immediate ? !input.arrivalMinutes || input.scheduledAt : input.arrivalMinutes !== undefined) {
      throw AppError.badRequest('Kelish vaqtini tekshiring.');
    }
    const scheduledAt = immediate
      ? new Date(Math.ceil(Date.now()/60000 + input.arrivalMinutes!) * 60000)
      : future(input.scheduledAt, order.preferred_time, order.created_at);
    const offer = await tx.offer.create({
      data: {
        orderId,
        masterId: masterProfile.id,
        sharePhone: input.sharePhone,
        proposedPrice: new Prisma.Decimal(input.proposedPrice.toFixed(2)),
        scheduledAt,
        estimatedArrival: immediate ? input.arrivalMinutes + ' daqiqa' : appointmentText(scheduledAt),
        comment: input.comment ?? null,
        status: OfferStatus.PENDING,
      },
      select: {
        id: true,
        orderId: true,
        masterId: true,
        proposedPrice: true,
        estimatedArrival: true, scheduledAt: true,
        comment: true,
        status: true,
        createdAt: true,
      },
    });
    await queueOfferSummary(tx, orderId);
    return offer;
  });

  return {
    ...created,
    proposedPrice: Number(created.proposedPrice),
  };
}

export async function listMyOffers(userId: string, query: MyOffersQuery) {
  await expireOverdueOrders();
  const masterProfile = await prisma.masterProfile.findUnique({
    where: { userId },
    select: contactMasterSelect,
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
        estimatedArrival: true, scheduledAt: true,
        comment: true,
        status: true,
        createdAt: true,
        order: {
          select: {
            id: true,
            title: true, type: true,
            district: true,
            preferredTime: true, scheduledAt: true,
            status: true,
            expiresAt: true,
            selectedOfferId: true,
            shareContact: true, shareLocation: true, workStop: true,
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
      const canSeeClientPhone = canSeeOrderContact(masterProfile, offer.order, offer);

      return {
        ...offer,
        scheduledAt: offer.status==='ACCEPTED' ? offer.order.scheduledAt ?? offer.scheduledAt : offer.scheduledAt,
        proposedPrice: Number(offer.proposedPrice),
        order: {
          ...offer.order,
          scheduledAt:offer.status==='ACCEPTED' ? offer.order.scheduledAt : undefined,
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
        orderId: true,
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

    await expireOverdueOrders(tx, offer.orderId);
    const [current] = await tx.$queryRaw<{ type: string; status: string }[]>`
      SELECT type, status FROM orders WHERE id=${offer.orderId}::uuid AND type='DIRECT' FOR UPDATE
    `;
    if (current?.type === 'DIRECT') {
      if (current.status !== 'OPEN' || !(await tx.offer.updateMany({
        where: { id: offerId, status: 'PENDING' }, data: { status: 'REJECTED' },
      })).count) throw AppError.conflict('Taklif holati o‘zgargan.', 'OFFER_NOT_WITHDRAWABLE');
      await tx.order.update({ where: { id: offer.orderId }, data: { directResult: 'WITHDRAWN' } });
      await queueOfferSummary(tx, offer.orderId);
      await queueDirectEnd(tx, offer.orderId, true);
      return { id: offerId };
    }
    // Lock the same parent row as confirmMatch before deleting. The earlier
    // lookup is for ownership/errors only; recheck the live row at write time.
    const removed = await tx.$executeRaw`
      DELETE FROM "offers" AS f
      USING (
        SELECT id, selected_offer_id FROM orders
        WHERE id = ${offer.orderId}::uuid
        FOR UPDATE
      ) AS locked
      WHERE f.id = ${offerId}::uuid AND f.order_id = locked.id
        AND f.master_id = ${masterProfile.id}::uuid AND f.status = 'PENDING'
        AND locked.selected_offer_id IS DISTINCT FROM f.id
    `;
    if (removed !== 1) {
      throw AppError.conflict('This offer can no longer be withdrawn', 'OFFER_NOT_WITHDRAWABLE');
    }

    await queueOfferSummary(tx, offer.orderId, true);
    return { id: offerId };
  });
}
