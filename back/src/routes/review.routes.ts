import { UserRole } from '@prisma/client';
import { Router } from 'express';
import * as reviewController from '../controllers/review.controller';
import { authMiddleware, roleGuard } from '../middlewares/auth.middleware';
import { validate } from '../middlewares/validate.middleware';
import {
  createReviewSchema,
  masterReviewsParamsSchema,
  masterReviewsQuerySchema,
} from '../validators/review.validator';

const router = Router();

router.post(
  '/',
  authMiddleware,
  roleGuard(UserRole.CLIENT),
  validate({ body: createReviewSchema }),
  reviewController.createReview,
);

router.get(
  '/master/:masterId',
  validate({ params: masterReviewsParamsSchema, query: masterReviewsQuerySchema }),
  reviewController.getMasterReviews,
);

export default router;
