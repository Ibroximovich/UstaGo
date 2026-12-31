import { future } from '../utils/appointment';
import { queueWork, queueTimers } from './orderNotice.service';
import {
  OfferStatus,
  OrderStatus,
  Prisma,
  UserRole,
  VerificationStatus,
} from '@prisma/client';
import { queueClosed, queueMatch, queueNewOrder, queueDirectEnd, queueOfferSummary } from './orderNotice.service';
import { checkAreaFilter, orderArea, validateAreas } from './areas.service';
import { completeWork, cancelFinishNotices } from './work.service';
import { DEFAULT_TTL_HOURS, matchingOpenOrders, matchesOpenOrder } from '../utils/orderMatching';
import { orderProblems } from '../config/orderProblems';
import { prepareOrderPhotos } from './orderPhoto.service';
import { prisma } from '../config/prisma';
import { AuthenticatedUser } from '../types/express';
import { AppError } from '../utils/appError';
import { canSeeOrderContact, contactMasterSelect } from '../utils/orderContact';
import { expireOverdueOrders, orderTransaction } from '../utils/orderExpiry';
import {
  ConfirmMatchInput, CreateOrderInput,
  DirectAction,
  MyOrdersQuery,
  OrderFeedQuery,
} from '../validators/order.validator';

const DEFAULT_MAX_OFFERS = 5;
// Historical rejections do not take any of the five places in an open search.
const countedOffers = { where: { NOT: { status: 'REJECTED', order: { status: 'OPEN' } } } } as const;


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
    DRAFT: { msg: 'Avval arizani yuboring.', code: 'MASTER_NOT_APPROVED' },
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

export async function createOrder(clientId: string, input: CreateOrderInput, files: Express.Multer.File[] = []) {
  const category = await prisma.category.findFirst({
    where: {
      id: input.categoryId,
      isActive: true,
    },
    select: { id: true, slug: true },
  });

  if (!category) {
    throw AppError.badRequest(
      'Xizmat turi topilmadi yoki faol emas.',
      undefined,
      'INVALID_CATEGORY',
    );
  }

  const problem = orderProblems(category.slug).find(item => item.title === input.title);
  if (!problem) throw AppError.badRequest('Xizmatga mos muammoni tanlang.', undefined, 'INVALID_PROBLEM');
  if (problem.requiresDescription && !input.description) {
    throw AppError.badRequest('Muammo haqida ma’lumot yozing.', undefined, 'DESCRIPTION_REQUIRED');
  }

  const include = { category: { select: categorySelect }, _count: { select: { offers: true } } };
  const [area] = await validateAreas(prisma, input.regionCode, [input.districtCode]);
  const photos = await prepareOrderPhotos(files);
  const order = await prisma.$transaction(async tx => {
    const target = input.targetMasterId;
    let masterUser: string | undefined;
    if (target) {
      const [master] = await tx.$queryRaw<{ user_id: string; ready: boolean; available: boolean }[]>`
        SELECT mp.user_id, (u.is_active AND mp.verification_status='APPROVED') AS ready, mp.is_available AS available
        FROM master_profiles mp JOIN users u ON u.id=mp.user_id
        WHERE mp.id=${target}::uuid FOR SHARE OF mp,u
      `;
      if (!master?.ready) throw AppError.conflict('Bu usta hozir so‘rov qabul qilmaydi.', 'MASTER_UNAVAILABLE');
      if (master.user_id === clientId) throw AppError.forbidden('O‘zingizga so‘rov yubora olmaysiz.', 'SELF_ORDER');
      if (!master.available) throw AppError.conflict('Usta hozir band.', 'MASTER_BUSY');
      const specialty = await tx.$queryRaw<unknown[]>`SELECT 1 FROM master_categories mc JOIN categories c ON c.id=mc.category_id
        WHERE mc.master_profile_id=${target}::uuid AND c.id=${input.categoryId}::uuid AND c.is_active FOR SHARE OF mc,c`;
      if (!specialty.length) throw AppError.conflict('Usta bu xizmatni ko‘rsatmaydi.', 'MASTER_CATEGORY_MISMATCH');
      masterUser = master.user_id;
    }
    const created = await tx.order.create({
      data: {
        clientId,
        categoryId: input.categoryId,
        requestId: input.requestId,
        title: problem.title,
        description: input.description,
        images: photos.map(photo => photo.id),
        photos: photos.length ? { create: photos } : undefined,
        district: area.name, regionCode: area.regionCode, districtCode: area.code,
        address: input.address || null,
        locationLat: input.locationLat ?? null,
        locationLng: input.locationLng ?? null,
        preferredTime: input.preferredTime,
        requestedAt: input.preferredTime === 'NOW' ? null : future(input.requestedAt, input.preferredTime),
        status: OrderStatus.OPEN,
        type: input.type, targetMasterId: target,
        maxOffers: target ? 1 : DEFAULT_MAX_OFFERS,
        ...(target && { createdAt: new Date() }),
        expiresAt: resolveExpiresAt(input),
      },
      include,
    });
    if (masterUser && !await matchesOpenOrder(tx, masterUser, created.id)) {
      throw AppError.conflict('Usta ushbu viloyat va hududda xizmat ko‘rsatmaydi yoki masofa 50 km dan oshgan.', 'OUTSIDE_SERVICE_AREA');
    }
    await queueNewOrder(tx, created.id);
    return created;
  }).catch(async (error: unknown) => {
    // A retry or concurrent tap can only return an order owned by this account.
    if (input.requestId && error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      const existing = await prisma.order.findUnique({
        where: { clientId_requestId: { clientId, requestId: input.requestId } }, include,
      });
      if (existing) return existing;
    }
    throw error;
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
        id: true, type: true,
        title: true,
        description: true,
        images: true,
        district: true, ...orderArea,
        locationLat: true,
        locationLng: true,
        preferredTime: true, requestedAt: true,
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
            estimatedArrival: true, scheduledAt: true,
            status: true,
            master: { select: masterSummarySelect },
          },
        },
        _count: { select: { offers: countedOffers } },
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

  await checkAreaFilter(query);
  const { page, limit, categoryId, district, regionCode, districtCode } = query;
  const skip = (page - 1) * limit;
  const { orders, distances, total } = await prisma.$transaction(async tx => {
    const masterProfile = await tx.masterProfile.findUnique({
      where: { userId }, select: { id: true, verificationStatus: true },
    });
    if (!masterProfile) {
      throw AppError.notFound('Usta profili topilmadi.', 'MASTER_PROFILE_NOT_FOUND');
    }
    ensureApprovedMaster(masterProfile.verificationStatus);

    // Count before paging, even for a page beyond the end. Load details only for the requested IDs.
    const rows = await tx.$queryRaw<{ id: string | null; km: number | null; total: number }[]>`
      WITH eligible AS (${matchingOpenOrders({ userId, categoryId, district, regionCode, districtCode })})
      SELECT page.id, page.km, totals.total
      FROM (SELECT count(*)::int AS total FROM eligible) totals
      LEFT JOIN (
        SELECT id, km FROM eligible ORDER BY preferred_time, created_at DESC, id
        LIMIT ${limit} OFFSET ${skip}
      ) page ON true
    `;
    const distances = new Map<string, number | null>();
    for (const row of rows) {
      if (row.id) distances.set(row.id, row.km === null ? null : Math.round(row.km * 10) / 10);
    }
    const orders = await tx.order.findMany({
      where: { id: { in: [...distances.keys()] } },
      select: {
        id: true, type: true,
        title: true,
        description: true,
        images: true,
        district: true, ...orderArea,
        preferredTime: true, requestedAt: true,
        status: true,
        maxOffers: true,
        expiresAt: true,
        createdAt: true,
        category: { select: categorySelect },
        // The feed never selects the client's phone or exact coordinates.
        client: {
          select: {
            id: true,
            fullName: true,
          },
        },
        _count: { select: { offers: countedOffers } },
        offers: {
          where: { masterId: masterProfile.id },
          select: {
            id: true,
            proposedPrice: true,
            estimatedArrival: true, scheduledAt: true,
            status: true,
            createdAt: true,
          },
          take: 1,
        },
      },
      orderBy: [{ preferredTime: 'asc' }, { createdAt: 'desc' }, { id: 'asc' }],
    });
    return { orders, distances, total: rows[0].total };
  }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });

  return {
    items: orders.map((order) => ({
      id: order.id, type: order.type,
      title: order.title,
      description: order.description,
      images: order.images,
      district: order.district, area: order.area, regionCode: order.regionCode, districtCode: order.districtCode,
      distanceKm: distances.get(order.id),
      preferredTime: order.preferredTime, requestedAt: order.requestedAt,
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

export async function getOrderById(orderId: string, user: AuthenticatedUser, preview = false) {
  await expireOverdueOrders(prisma, orderId);

  const data = await prisma.order.findUnique({
    where: { id: orderId },
    select: {
      id: true,
      clientId: true,
      shareLocation: true, landmark: true, scheduledAt: true, workRevision: true, followUps: true, promptAt:true,
      shareContact: true, workStop: true, finishRequestedAt: true, objectedAt: true, continuedAt: true,
      completionMode: true, completedAt: true, review: { select: { id: true } },
      complaints: { where: { status: 'OPEN' }, select: { reporterId: true } },
      restartedAs: { select: { id: true } },
      type: true, targetMasterId: true, directResult: true,
      categoryId: true,
      title: true,
      description: true,
      images: true,
      district: true, ...orderArea, address: true,
      locationLat: true,
      locationLng: true,
      preferredTime: true, requestedAt: true,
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
          estimatedArrival: true, scheduledAt: true,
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
          estimatedArrival: true, scheduledAt: true,
          comment: true,
          status: true,
          createdAt: true,
          master: { select: masterSummarySelect },
        },
        orderBy: { createdAt: 'desc' },
      },
    },
  });

  if (!data) {
    throw AppError.notFound('Order not found', 'ORDER_NOT_FOUND');
  }
  const { complaints, restartedAs, ...order } = data;
  const complaintState = {
    hasOpenComplaint: complaints.length > 0,
    myOpenComplaint: complaints.some(c => c.reporterId === user.id),
  };

  const offersCount = order.status === 'OPEN' ? order.offers.filter(f => f.status === 'PENDING').length : order.offers.length;
  const isAdmin = user.role === UserRole.ADMIN;
  const isOwner = order.clientId === user.id;

  if (isAdmin || isOwner) {
    const contact = isOwner && !order.workStop && order.status === OrderStatus.MATCHED && order.selectedOfferId
      ? await prisma.offer.findFirst({
          where: {
            id: order.selectedOfferId, orderId, status: OfferStatus.ACCEPTED, sharePhone: true,
            selectedForOrder: { status: OrderStatus.MATCHED, clientId: user.id, workStop: null },
            master: { verificationStatus: VerificationStatus.APPROVED, user: { isActive: true, phoneVerifiedAt: { not: null } } },
          },
          select: { master: { select: { user: { select: { phone: true } } } } },
        }) : null;
    return {
      ...order,
      ...complaintState, restartedAs,
      ...(contact && { selectedMasterPhone: contact.master.user.phone }),
      offersCount,
      selectedOffer: order.selectedOffer ? serializeOffer(order.selectedOffer) : null,
      offers: order.offers.map(serializeOffer),
    };
  }

  if (user.masterStatus) {
    const masterProfile = await prisma.masterProfile.findUnique({
      where: { userId: user.id },
      select: contactMasterSelect,
    });

    if (!masterProfile) {
      throw AppError.forbidden('Access denied to this order', 'FORBIDDEN');
    }

    if (order.type === 'DIRECT' && (masterProfile.id !== order.targetMasterId ||
        masterProfile.verificationStatus !== 'APPROVED' || !masterProfile.user.isActive)) {
      throw AppError.forbidden('Bu shaxsiy so‘rov sizga tegishli emas.', 'FORBIDDEN');
    }
    const myOffer = order.offers.find((offer) => offer.masterId === masterProfile.id);
    const isSelectedMaster = order.selectedOffer?.masterId === masterProfile.id;

    if (!myOffer && !isSelectedMaster) {
      // The link grants no permission. Return only feed fields after a fresh eligibility check.
      if ((preview || order.type === 'DIRECT') && await matchesOpenOrder(prisma, user.id, order.id)) {
        return {
          id: order.id, type: order.type, category: order.category, title: order.title, description: order.description,
          district: order.district, area: order.area, regionCode: order.regionCode, districtCode: order.districtCode, preferredTime: order.preferredTime, requestedAt: order.requestedAt, images: order.images,
          status: order.status, maxOffers: order.maxOffers, offersCount,
          expiresAt: order.expiresAt, createdAt: order.createdAt, offers: [], selectedOffer: null,
        };
      }
      throw AppError.forbidden('Bu buyurtma siz uchun mavjud emas.', 'FORBIDDEN');
    }

    const canSeeContact = canSeeOrderContact(masterProfile, order, myOffer);
    const { locationLat, locationLng, address, landmark, client, directResult, promptAt, followUps,
      scheduledAt, workRevision, shareContact, shareLocation, ...orderFields } = order;

    return {
      ...orderFields,
      ...(isSelectedMaster && { ...complaintState, promptAt, followUps, scheduledAt, workRevision }),
      ...((order.workStop || order.status === 'CANCELLED') && { images: [] }),
      ...(order.type === 'DIRECT' && { directResult }),
      ...(canSeeContact ? { locationLat, locationLng, address, landmark } : {}),
      offersCount,
      client: {
        id: client.id,
        fullName: client.fullName,
        ...(canSeeContact ? { phone: client.phone } : {}),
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
  afterObjection = false,
) {
  return orderTransaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM orders WHERE id = ${orderId}::uuid FOR UPDATE`;
    const order = await tx.order.findUnique({
      where: { id: orderId },
      select: {
        id: true,
        clientId: true, objectedAt: true, workStop: true,
        selectedOffer: {select:{master:{select:{userId:true}}}},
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
      await expireOverdueOrders(tx, orderId);
      return null; // commit EXPIRED before returning the conflict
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

    if ((targetStatus === 'COMPLETED' && order.workStop) || !!order.objectedAt !== afterObjection) {
      throw AppError.conflict('Buyurtma holati o‘zgargan. Sahifani yangilang.', 'WORK_CHANGED');
    }
    if (targetStatus === 'COMPLETED') {
      await completeWork(tx, orderId, new Date());
    } else {
      await tx.order.update({ where: { id: orderId }, data: { status: 'CANCELLED', shareContact: false, shareLocation: false, attention: null, promptAt:null } });
      await cancelFinishNotices(tx, orderId, 'ORDER_CANCELLED');
      if (order.selectedOffer) await queueWork(tx,orderId,order.selectedOffer.master.userId,'CANCELLED');
      await queueClosed(tx, [orderId]);
    }
    return tx.order.findUniqueOrThrow({
      where: { id: orderId },
      include: {
        category: { select: categorySelect },
        _count: { select: { offers: countedOffers } },
      },
    });
  });
}

// All answers and conversion serialize on the same parent row as bidding and acceptance.
export async function directAction(orderId: string, userId: string, input: DirectAction) {
  return orderTransaction(async tx => {
    await tx.$queryRaw`SELECT id FROM orders WHERE id=${orderId}::uuid FOR UPDATE`;
    const order = await tx.order.findUnique({
      where: { id: orderId },
      select: {
        type: true, targetMasterId: true, clientId: true, status: true, directResult: true,
        targetMaster: { select: { userId: true, verificationStatus: true } },
        offers: { where: { status: 'PENDING' }, select: { id: true } },
      },
    });
    if (!order) throw AppError.notFound('Buyurtma topilmadi.', 'ORDER_NOT_FOUND');
    const decline = input.action === 'DECLINE';
    if (decline ? order.targetMaster?.userId !== userId || order.targetMaster?.verificationStatus !== 'APPROVED'
      : order.clientId !== userId) throw AppError.forbidden('Ruxsat yo‘q.', 'FORBIDDEN');
    if (order.type !== 'DIRECT' || order.status !== 'OPEN') {
      throw AppError.conflict('Shaxsiy so‘rov allaqachon yopilgan.', 'DIRECT_CLOSED');
    }
    if (await expireOverdueOrders(tx, orderId)) return null;
    const pending = order.offers[0];
    if (decline || input.action === 'REJECT') {
      if (order.directResult || (decline ? !!pending : pending?.id !== input.offerId)) {
        throw AppError.conflict('So‘rov holati o‘zgargan.', 'DIRECT_CHANGED');
      }
    }
    if (pending && input.action !== 'CANCEL') {
      const bid = await tx.offer.findUniqueOrThrow({where:{id:pending.id},select:{master:{select:{userId:true}}}});
      await queueWork(tx, orderId, bid.master.userId, 'DIRECT_REJECTED');
      await tx.offer.update({ where: { id: pending.id }, data: { status: 'REJECTED' } });
    }
    if (input.action === 'CANCEL') {
      await tx.order.update({ where: { id: orderId }, data: { status: 'CANCELLED' } });
      await queueClosed(tx, [orderId]);
    } else {
      const broadcast = input.action === 'BROADCAST';
      await tx.order.update({ where: { id: orderId }, data: broadcast ? {
        type: 'BROADCAST', previousMasterId: order.targetMasterId, targetMasterId: null, maxOffers: DEFAULT_MAX_OFFERS,
      } : { directResult: decline ? 'MASTER_DECLINED' : 'CLIENT_DECLINED' } });
      if (pending) await queueOfferSummary(tx, orderId);
      await queueDirectEnd(tx, orderId, !broadcast);
      if (broadcast) await queueNewOrder(tx, orderId);
    }
    return true;
  });
}

interface LockedOrderForMatch {
  target_master_id: string | null;
  id: string;
  client_id: string;
  status: OrderStatus;
  expires_at: Date;
}

export async function confirmMatch(orderId: string, clientId: string, input: ConfirmMatchInput) {
  const { offerId, scheduledAt: legacyTime, ...consents } = input;
  return orderTransaction(async (tx) => {
    // Row-level lock prevents concurrent double-matching / race with expiry or closing
    const lockedRows = await tx.$queryRaw<LockedOrderForMatch[]>`
      SELECT id, client_id, status, expires_at, target_master_id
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
      await expireOverdueOrders(tx, orderId);
      return null; // commit EXPIRED before returning the conflict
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
        masterId: true,
        master: { select: { userId: true } }, scheduledAt: true,
        status: true,
      },
    });

    if (!targetOffer) {
      throw AppError.notFound('Offer not found for this order', 'OFFER_NOT_FOUND');
    }

    if (targetOffer.master.userId === clientId) {
      throw AppError.forbidden('O‘z taklifingizni tanlay olmaysiz.', 'SELF_MATCH');
    }

    if (targetOffer.status !== OfferStatus.PENDING) {
      throw AppError.conflict(
        `Only PENDING offers can be accepted (current status: ${targetOffer.status})`,
        'OFFER_NOT_PENDING',
      );
    }

    // Hold both eligibility rows until commit so moderation cannot slip
    // between this check and assigning the selected offer.
    const [eligible] = await tx.$queryRaw<{ id: string }[]>`
      SELECT mp.id
      FROM master_profiles mp
      JOIN users u ON u.id = mp.user_id
      WHERE mp.id = ${targetOffer.masterId}::uuid
        AND mp.verification_status = 'APPROVED' AND u.is_active
      FOR SHARE OF mp, u
    `;
    if (lockedOrder.target_master_id && (lockedOrder.target_master_id !== targetOffer.masterId ||
        !await matchesOpenOrder(tx, targetOffer.master.userId, orderId))) {
      throw AppError.conflict('Usta hozir bu so‘rovni qabul qila olmaydi.', 'MASTER_UNAVAILABLE');
    }
    if (!eligible) {
      throw AppError.conflict('This master is no longer eligible for selection', 'MASTER_NOT_ELIGIBLE');
    }

    if (lockedOrder.expires_at <= new Date()) {
      await expireOverdueOrders(tx, orderId);
      return null;
    }

    const scheduledAt = targetOffer.scheduledAt ?? future(legacyTime);
    if (+scheduledAt <= Date.now()) throw AppError.conflict('Taklif vaqti o‘tgan.', 'TIME_PASSED');
    const others = await tx.offer.findMany({
      where: {orderId, id: {not: offerId}, status:'PENDING'},
      select: {master:{select:{userId:true}}},
    });
    for (const other of others) await queueWork(tx, orderId, other.master.userId, 'NOT_SELECTED');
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
        ...consents, scheduledAt, promptAt: new Date(+scheduledAt + 3*3600000),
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
            estimatedArrival: true, scheduledAt: true,
            comment: true,
            status: true,
            createdAt: true,
            master: { select: masterSummarySelect },
          },
        },
        _count: { select: { offers: countedOffers } },
      },
    });

    await queueMatch(tx, orderId, clientId, targetOffer.master.userId);
    await queueTimers(tx, orderId, targetOffer.master.userId, scheduledAt, 0);
    return {
      ...updatedOrder,
      offersCount: updatedOrder._count.offers,
      selectedOffer: updatedOrder.selectedOffer
        ? serializeOffer(updatedOrder.selectedOffer)
        : null,
    };
  });
}
