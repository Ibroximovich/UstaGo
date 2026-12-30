import { Prisma } from '@prisma/client';
import { prisma } from '../config/prisma';
import { AppError } from '../utils/appError';

export const profileAreas = {
  regionCode: true, region: { select: { name: true } },
  serviceAreas: { select: { districtCode: true } },
} as const;

export const orderArea = {
  regionCode: true, districtCode: true,
  area: { select: { region: { select: { name: true } } } },
} as const;

export function regions() {
  return prisma.region.findMany({
    orderBy: { name: 'asc' },
    include: { districts: { select: { code: true, name: true }, orderBy: { name: 'asc' } } },
  });
}

export async function validateAreas(db: Prisma.TransactionClient, regionCode: string, codes: string[]) {
  const selected = await db.district.findMany({
    where: { regionCode, code: { in: codes } }, orderBy: { name: 'asc' },
  });
  if (!codes.length || selected.length !== codes.length) {
    throw AppError.badRequest('Viloyat va hudud tanlovini tekshiring.', undefined, 'INVALID_AREA');
  }
  return selected;
}

export async function checkAreaFilter({regionCode,districtCode}: {regionCode?: string; districtCode?: string}) {
  if (districtCode) await validateAreas(prisma, regionCode ?? '', [districtCode]);
}
