import { UserRole } from '@prisma/client';
import { NextFunction, Request, Response } from 'express';
import { prisma } from '../config/prisma';
import { AppError } from '../utils/appError';
import { asyncHandler } from '../utils/asyncHandler';
import { verifyAccessToken } from '../utils/jwt';

function extractBearerToken(authHeader?: string): string | null {
  if (!authHeader) {
    return null;
  }
  const [scheme, token] = authHeader.split(' ');
  if (scheme !== 'Bearer' || !token) {
    return null;
  }
  return token.trim();
}

export const authMiddleware = asyncHandler(
  async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    const token = extractBearerToken(req.headers.authorization);

    if (!token) {
      throw AppError.unauthorized('Authorization Bearer token is required', 'MISSING_TOKEN');
    }

    const payload = verifyAccessToken(token);

    const user = await prisma.user.findUnique({
      where: {
        id: payload.sub,
        refreshTokens: { some: { sessionId: payload.sid, revokedAt: null, expiresAt: { gt: new Date() } } },
      },
      select: {
        id: true,
        phone: true,
        role: true,
        isActive: true,
        phoneVerifiedAt: true,
        phoneVerificationMethod: true,
        masterProfile: { select: { verificationStatus: true } },
      },
    });

    if (!user) {
      throw AppError.unauthorized('Sessiya yakunlangan.', 'SESSION_REVOKED');
    }

    if (!user.isActive) {
      throw AppError.forbidden('Your account has been deactivated', 'ACCOUNT_DISABLED');
    }

    req.user = {
      id: user.id,
      role: user.role,
      phone: user.phone,
      phoneVerified: !!user.phoneVerifiedAt && user.phoneVerificationMethod === 'TELEGRAM_CONTACT',
      masterStatus: user.masterProfile?.verificationStatus,
    };

    next();
  },
);

export function requireVerifiedPhone(req: Request, _res: Response, next: NextFunction) {
  if (!req.user?.phoneVerified) {
    return next(AppError.forbidden('Telefon raqamingizni Telegram orqali tasdiqlang.', 'PHONE_NOT_VERIFIED'));
  }
  next();
}

export function roleGuard(...allowedRoles: UserRole[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(AppError.unauthorized('Authentication required', 'UNAUTHORIZED'));
      return;
    }

    const { role, masterStatus } = req.user;
    // Roles on ordinary accounts describe their origin. A display mode is not a permission.
    const allowed = role === UserRole.ADMIN
      ? allowedRoles.includes(UserRole.ADMIN)
      : allowedRoles.includes(UserRole.CLIENT) ||
        (allowedRoles.includes(UserRole.MASTER) && !!masterStatus);
    if (!allowed) {
      next(
        AppError.forbidden(
          `Access denied. Required role(s): ${allowedRoles.join(', ')}`,
          'FORBIDDEN_ROLE',
        ),
      );
      return;
    }

    // Read-only access to prior offers is retained with the 2A contact filter.
    if (allowedRoles.includes(UserRole.MASTER) && masterStatus === 'BLOCKED' && req.method !== 'GET') {
      return next(AppError.forbidden('Usta profilingiz bloklangan.', 'MASTER_BLOCKED'));
    }
    next();
  };
}
