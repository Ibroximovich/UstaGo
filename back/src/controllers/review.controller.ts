import { Request, Response } from 'express';
import * as reviewService from '../services/review.service';
import { AppError } from '../utils/appError';
import { asyncHandler } from '../utils/asyncHandler';
import { CreateReviewInput, MasterReviewsQuery } from '../validators/review.validator';

export const createReview = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  if (!req.user) {
    throw AppError.unauthorized('Authentication required', 'UNAUTHORIZED');
  }

  const result = await reviewService.createReview(req.user.id, req.body as CreateReviewInput);

  res.status(201).json({
    success: true,
    message: 'Review submitted successfully',
    data: result,
  });
});

export const getMasterReviews = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  const result = await reviewService.listMasterReviews(
    req.params.masterId,
    req.query as unknown as MasterReviewsQuery,
  );

  res.status(200).json({
    success: true,
    data: result,
  });
});
