import { UserRole, VerificationStatus } from '@prisma/client';

export interface AuthenticatedUser {
  id: string;
  role: UserRole;
  phone: string;
  phoneVerified: boolean;
  masterStatus?: VerificationStatus;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
    }
  }
}

export {};
