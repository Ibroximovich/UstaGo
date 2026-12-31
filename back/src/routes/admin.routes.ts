import { z } from 'zod';
import { UserRole } from '@prisma/client';
import { Router } from 'express';
import * as adminController from '../controllers/admin.controller';
import { authMiddleware, roleGuard } from '../middlewares/auth.middleware';
import { validate } from '../middlewares/validate.middleware';
import {
  adminIdParamsSchema,
  adminListMastersQuerySchema,
  adminListOrdersQuerySchema,
  adminListUsersQuerySchema,
  updateUserStatusSchema,
  verifyMasterSchema,
} from '../validators/admin.validator';

const router = Router();

router.use(authMiddleware, roleGuard(UserRole.ADMIN));

router.get(
  '/masters',
  validate({ query: adminListMastersQuerySchema }),
  adminController.listMasters,
);
router.patch(
  '/masters/:id/verify',
  validate({ params: adminIdParamsSchema, body: verifyMasterSchema }),
  adminController.verifyMaster,
);
router.get(
  '/orders',
  validate({ query: adminListOrdersQuerySchema }),
  adminController.listOrders,
);
router.get('/complaints', validate({ query: z.object({ id:z.string().uuid().optional(), page: z.coerce.number().int().min(1).default(1) }) }),
  adminController.listComplaints);
router.patch('/complaints/:id/resolve', validate({ params: adminIdParamsSchema,
  body: z.object({ adminNote: z.string().trim().min(1).max(500) }).strict() }), adminController.resolveComplaint);
router.get('/users', validate({ query: adminListUsersQuerySchema }), adminController.listUsers);
router.patch(
  '/users/:id/status',
  validate({ params: adminIdParamsSchema, body: updateUserStatusSchema }),
  adminController.updateUserStatus,
);
router.get('/stats', adminController.getStats);

export default router;
