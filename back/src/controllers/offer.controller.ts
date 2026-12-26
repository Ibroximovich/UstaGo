import { Request, Response } from 'express';
import * as offerService from '../services/offer.service';
import { AppError } from '../utils/appError';
import { asyncHandler } from '../utils/asyncHandler';
import { CreateOfferInput, MyOffersQuery } from '../validators/offer.validator';

export const createOffer = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  if (!req.user) {
    throw AppError.unauthorized('Authentication required', 'UNAUTHORIZED');
  }

  const offer = await offerService.createOffer(
    req.params.orderId,
    req.user.id,
    req.body as CreateOfferInput,
  );

  res.status(201).json({
    success: true,
    message: 'Offer submitted successfully',
    data: { offer },
  });
});

export const getMyOffers = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  if (!req.user) {
    throw AppError.unauthorized('Authentication required', 'UNAUTHORIZED');
  }

  const result = await offerService.listMyOffers(
    req.user.id,
    req.query as unknown as MyOffersQuery,
  );

  res.status(200).json({
    success: true,
    data: result,
  });
});

export const withdrawOffer = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  if (!req.user) {
    throw AppError.unauthorized('Authentication required', 'UNAUTHORIZED');
  }

  const result = await offerService.withdrawOffer(req.params.id, req.user.id);

  res.status(200).json({
    success: true,
    message: 'Offer withdrawn successfully',
    data: result,
  });
});
