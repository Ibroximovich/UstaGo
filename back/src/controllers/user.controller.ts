import { Request, Response } from 'express';
import * as userService from '../services/user.service';
import { AppError } from '../utils/appError';
import { asyncHandler } from '../utils/asyncHandler';
import { UpdateMyUserInput } from '../validators/user.validator';

export const updateMe = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  if (!req.user) {
    throw AppError.unauthorized('Authentication required', 'UNAUTHORIZED');
  }

  const user = await userService.updateMyUserProfile(req.user.id, req.body as UpdateMyUserInput);

  res.status(200).json({
    success: true,
    message: 'Profile updated successfully',
    data: { user },
  });
});
