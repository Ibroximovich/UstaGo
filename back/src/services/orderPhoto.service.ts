import { randomUUID } from 'crypto';
import sharp from 'sharp';
import { OrderStatus, Prisma, UserRole, VerificationStatus } from '@prisma/client';
import { prisma } from '../config/prisma';
import { AuthenticatedUser } from '../types/express';
import { matchesOpenOrder } from '../utils/orderMatching';
import { AppError } from '../utils/appError';

export async function prepareOrderPhotos(files: Express.Multer.File[]) {
  const photos: { id: string; data: Uint8Array<ArrayBuffer> }[] = [];
  // Decode sequentially to bound peak memory. Re-encoding strips EXIF, GPS, XMP and trailing data.
  for (const file of files) {
    if (file.size > 5 * 1024 * 1024) {
      throw AppError.badRequest('Rasm hajmi 5 MB dan oshmasligi kerak.', undefined, 'FILE_TOO_LARGE');
    }
    try {
      const image = sharp(file.buffer, { limitInputPixels: 50_000_000, failOn: 'warning' });
      const meta = await image.metadata();
      if (!['jpeg', 'png', 'webp'].includes(meta.format) ||
          file.mimetype !== 'image/' + meta.format || (meta.pages ?? 1) !== 1) {
        throw new Error('Invalid format');
      }
      const bytes = await image.rotate().resize(1600, 1600, { fit: 'inside', withoutEnlargement: true })
        .webp({ quality: 82 }).toBuffer();
      photos.push({ id: randomUUID(), data: new Uint8Array(bytes) });
    } catch {
      throw AppError.badRequest('Rasmni o‘qib bo‘lmadi. JPG, PNG yoki WebP rasm tanlang.', undefined, 'INVALID_IMAGE');
    }
  }
  return photos;
}

export async function getOrderPhoto(orderId: string, id: string, user: AuthenticatedUser) {
  const photo = await prisma.$transaction(async tx => {
    const access: Prisma.OrderWhereInput[] = [{ clientId: user.id }];
    if (user.masterStatus === VerificationStatus.APPROVED) {
      if (await matchesOpenOrder(tx, user.id, orderId)) access.push({ status: OrderStatus.OPEN });
      access.push({
        status: { in: [OrderStatus.MATCHED, OrderStatus.COMPLETED] }, workStop: null,
        selectedOffer: {
          master: { userId: user.id, verificationStatus: VerificationStatus.APPROVED, user: { isActive: true } },
          status: 'ACCEPTED',
        },
      });
    }
    return tx.orderPhoto.findFirst({
      where: { id, orderId, ...(user.role === UserRole.ADMIN ? {} : { order: { OR: access } }) },
      select: { data: true },
    });
  }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });
  if (!photo) throw AppError.notFound('Rasm topilmadi.', 'PHOTO_NOT_FOUND');
  return Buffer.from(photo.data);
}
