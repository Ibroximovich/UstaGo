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
      where: { id: payload.sub },
      select: {
        id: true,
        phone: true,
        role: true,
        isActive: true,
      },
    });

    if (!user) {
      throw AppError.unauthorized('User associated with this token no longer exists', 'USER_NOT_FOUND');
    }

    if (!user.isActive) {
      throw AppError.forbidden('Your account has been deactivated', 'ACCOUNT_DISABLED');
    }

    req.user = {
      id: user.id,
      role: user.role,
      phone: user.phone,
    };

    next();
  },
);

export function roleGuard(...allowedRoles: UserRole[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(AppError.unauthorized('Authentication required', 'UNAUTHORIZED'));
      return;
    }

    if (!allowedRoles.includes(req.user.role)) {
      next(
        AppError.forbidden(
          `Access denied. Required role(s): ${allowedRoles.join(', ')}`,
          'FORBIDDEN_ROLE',
        ),
      );
      return;
    }

    next();
  };
}
