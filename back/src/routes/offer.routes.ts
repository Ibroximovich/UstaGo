import { UserRole } from '@prisma/client';
import { Router } from 'express';
import * as offerController from '../controllers/offer.controller';
import { authMiddleware, roleGuard } from '../middlewares/auth.middleware';
import { validate } from '../middlewares/validate.middleware';
import { myOffersQuerySchema, offerIdParamsSchema } from '../validators/offer.validator';

const router = Router();

router.use(authMiddleware);

router.get(
  '/my',
  roleGuard(UserRole.MASTER),
  validate({ query: myOffersQuerySchema }),
  offerController.getMyOffers,
);
router.patch(
  '/:id/withdraw',
  roleGuard(UserRole.MASTER),
  validate({ params: offerIdParamsSchema }),
  offerController.withdrawOffer,
);

export default router;
