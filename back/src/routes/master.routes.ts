import { UserRole } from '@prisma/client';
import { Router } from 'express';
import * as masterController from '../controllers/master.controller';
import { authMiddleware, roleGuard } from '../middlewares/auth.middleware';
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
  validate(updateMasterAvailabilitySchema),
  masterController.updateMyAvailability,
);

// Public catalog routes
router.get('/', validate({ query: listMastersQuerySchema }), masterController.listMasters);
router.get('/:id', validate({ params: masterIdParamsSchema }), masterController.getMasterById);

export default router;
