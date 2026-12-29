import { UserRole } from '@prisma/client';
import { Router } from 'express';
import * as masterController from '../controllers/master.controller';
import { authMiddleware, roleGuard, requireVerifiedPhone } from '../middlewares/auth.middleware';
import { validate } from '../middlewares/validate.middleware';
import {
  listMastersQuerySchema,
  masterIdParamsSchema,
  updateMasterAvailabilitySchema,
  updateMasterProfileSchema,
} from '../validators/master.validator';

const router = Router();

// Authenticated MASTER self-management routes (must be registered before /:id)
router.get('/me/profile', authMiddleware, roleGuard(UserRole.MASTER), masterController.getMyProfile);
router.post('/me/submit', authMiddleware, roleGuard(UserRole.MASTER), requireVerifiedPhone, masterController.submit);
router.patch(
  '/me/profile',
  authMiddleware,
  roleGuard(UserRole.MASTER),
  validate({ body: updateMasterProfileSchema }),
  masterController.updateMyProfile,
);
router.patch(
  '/me/availability',
  authMiddleware,
  roleGuard(UserRole.MASTER),
  validate({ body: updateMasterAvailabilitySchema }),
  masterController.updateMyAvailability,
);

// Public catalog routes
router.get('/', validate({ query: listMastersQuerySchema }), masterController.listMasters);
router.get('/:id', validate({ params: masterIdParamsSchema }), masterController.getMasterById);

export default router;
