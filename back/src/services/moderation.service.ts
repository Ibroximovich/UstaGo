import { stat } from 'node:fs/promises';
import path from 'node:path';
import { env } from '../config/env';
import { Prisma } from '@prisma/client';
import { prisma } from '../config/prisma';
import { AppError } from '../utils/appError';
import { VerifyMasterInput } from '../validators/admin.validator';
import { enqueueNotice, wakeModerationWorker } from './moderationNotice.service';

type Tx = Prisma.TransactionClient;

export async function lockProfile(tx: Tx, userId: string) {
  // Match the user -> profile lock order used when switching modes.
  await tx.$queryRaw`SELECT id FROM users WHERE id=${userId}::uuid FOR UPDATE`;
  await tx.$queryRaw`SELECT id FROM master_profiles WHERE user_id=${userId}::uuid FOR UPDATE`;
  const profile = await tx.masterProfile.findUnique({ where: { userId },
    include: { categories: true, user: { select: { fullName: true, avatarUrl: true, isActive: true } } } });
  if (!profile) throw AppError.notFound('Usta profili topilmadi.', 'MASTER_PROFILE_NOT_FOUND');
  if (!profile.user.isActive) throw AppError.forbidden('Hisob nofaol.', 'ACCOUNT_DISABLED');
  return profile;
}

export const validName = (name: string) => name.trim().split(/\s+/).filter(word => /\p{L}/u.test(word)).length >= 2;

export async function checkApplication(tx: Tx, id: string, reviewingLegacy = false) {
  const p = await tx.masterProfile.findUniqueOrThrow({ where: { id }, include: {
    serviceAreas: { select: { districtCode: true } },
    categories: { where: { category: { isActive: true } } },
    user: { select: { fullName: true, phoneVerifiedAt: true, phoneVerificationMethod: true, avatarUrl: true, isActive: true } },
  } });
  const avatar = p.user.avatarUrl ?? '';
  const hasPhoto = /^\/uploads\/avatars\/[\w-]+\.(png|jpg|jpeg|webp|gif|avif)$/i.test(avatar)
    && await stat(path.join(env.UPLOAD_DIR, 'avatars', path.basename(avatar))).then(f => f.isFile() && f.size > 0, () => false);
  const missing = [
    !validName(p.user.fullName) && 'Ism va familiya',
    !hasPhoto && 'Profil rasmi',
    (!p.user.phoneVerifiedAt || p.user.phoneVerificationMethod !== 'TELEGRAM_CONTACT') && 'Tasdiqlangan telefon',
    !p.categories.length && 'Mutaxassislik',
    !p.experienceProvided && 'Ish tajribasi',
    (!p.regionCode || !p.serviceAreas.length) && !(reviewingLegacy && p.districts.length) && 'Viloyat va xizmat hududi',
    !p.bio?.trim() && 'O‘zingiz haqingizda',
  ].filter(Boolean);
  if (!p.user.isActive) throw AppError.forbidden('Hisob nofaol.', 'ACCOUNT_DISABLED');
  if (missing.length) throw AppError.badRequest('Profilni to‘ldiring. ' + missing.join(', '), missing, 'PROFILE_INCOMPLETE');
}

export async function submitApplication(userId: string) {
  const result = await prisma.$transaction(async tx => {
    const p = await lockProfile(tx, userId);
    if (p.verificationStatus === 'BLOCKED') throw AppError.forbidden('Profil bloklangan.', 'MASTER_BLOCKED');
    if (p.verificationStatus !== 'DRAFT' && p.verificationStatus !== 'REJECTED') {
      throw AppError.conflict('Bu ariza allaqachon yuborilgan.', 'ALREADY_SUBMITTED');
    }
    await checkApplication(tx, p.id);
    const updated = await tx.masterProfile.update({ where: { id: p.id }, data: {
      verificationStatus: 'PENDING', submittedAt: new Date(), isAvailable: false,
      moderationReason: null, revision: { increment: 1 },
    }, omit: { locationLat: true, locationLng: true } });
    await enqueueNotice(tx, updated, p.revision || p.verificationStatus === 'REJECTED' ? 'RESUBMITTED' : 'SUBMITTED');
    return updated;
  });
  wakeModerationWorker();
  return result;
}

export async function verifyMaster(id: string, input: VerifyMasterInput, adminId: string) {
  const result = await prisma.$transaction(async tx => {
    await tx.$queryRaw`SELECT id FROM master_profiles WHERE id=${id}::uuid FOR UPDATE`;
    const p = await tx.masterProfile.findUnique({ where: { id } });
    if (!p) throw AppError.notFound('Usta topilmadi.', 'MASTER_PROFILE_NOT_FOUND');
    const previousStatus = p.verificationStatus;
    const { status: action, reason, revision } = input;
    if (revision !== p.revision) throw AppError.conflict('Ariza o‘zgardi. Ro‘yxatni yangilang.', 'STALE_DECISION');
    const allowed = action === 'UNBLOCKED' ? previousStatus === 'BLOCKED'
      : action === 'BLOCKED' ? previousStatus !== 'DRAFT' && previousStatus !== 'BLOCKED'
      : previousStatus === 'PENDING';
    if (!allowed) throw AppError.conflict('Bu qaror joriy holatga mos kelmaydi.', 'INVALID_TRANSITION');
    if (action === 'APPROVED') await checkApplication(tx, id, true);
    const newStatus = action === 'UNBLOCKED' ? 'PENDING' : action;
    const master = await tx.masterProfile.update({ where: { id }, data: {
      verificationStatus: newStatus, moderationReason: reason || null, isAvailable: false,
      revision: { increment: 1 }, ...(action === 'UNBLOCKED' && { submittedAt: new Date() }),
    }, omit: { locationLat: true, locationLng: true },
    include: { user: { select: { id: true, fullName: true, phone: true, isActive: true } } } });
    await tx.moderationDecision.create({ data: {
      profileId: id, adminId, previousStatus, newStatus, action, createdAt: new Date(), reason: reason || null, revision: master.revision,
    } });
    await enqueueNotice(tx, master, action, reason);
    return { master: { ...master, ratingAvg: Number(master.ratingAvg) }, previousStatus, reason };
  });
  wakeModerationWorker();
  return result;
}
