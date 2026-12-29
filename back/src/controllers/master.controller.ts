import { submitApplication } from '../services/moderation.service';
import { Request, Response } from 'express';
import * as masterService from '../services/master.service';
import { AppError } from '../utils/appError';
import { asyncHandler } from '../utils/asyncHandler';
import {
  ListMastersQuery,
  UpdateMasterAvailabilityInput,
  UpdateMasterProfileInput,
} from '../validators/master.validator';

export const listMasters = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  const result = await masterService.listPublicMasters(req.query as unknown as ListMastersQuery);

  res.status(200).json({
    success: true,
    data: result,
  });
});

export const getMasterById = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  const master = await masterService.getPublicMasterById(req.params.id);

  res.status(200).json({
    success: true,
    data: { master },
  });
});

export const submit = asyncHandler(async (req: Request, res: Response) => {
  const profile = await submitApplication(req.user!.id);
  res.status(200).json({ success: true, data: { profile } });
});

export const getMyProfile = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  if (!req.user) {
    throw AppError.unauthorized('Authentication required', 'UNAUTHORIZED');
  }

  const profile = await masterService.getMyMasterProfile(req.user.id);

  res.status(200).json({
    success: true,
    data: { profile },
  });
});

export const updateMyProfile = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  if (!req.user) {
    throw AppError.unauthorized('Authentication required', 'UNAUTHORIZED');
  }

  const profile = await masterService.updateMyMasterProfile(
    req.user.id,
    req.body as UpdateMasterProfileInput,
  );

  res.status(200).json({
    success: true,
    message: 'Master profile updated successfully',
    data: { profile },
  });
});

export const updateMyAvailability = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw AppError.unauthorized('Authentication required', 'UNAUTHORIZED');
    }

    const profile = await masterService.updateMyAvailability(req.user.id, req.body as UpdateMasterAvailabilityInput);

    res.status(200).json({
      success: true,
      message: 'Availability status updated successfully',
      data: { profile },
    });
  },
);
