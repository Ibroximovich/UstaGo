import { Request, Response } from 'express';
import * as adminService from '../services/admin.service';
import { AppError } from '../utils/appError';
import { asyncHandler } from '../utils/asyncHandler';
import {
  AdminListMastersQuery,
  AdminListOrdersQuery,
  UpdateUserStatusInput,
  VerifyMasterInput,
} from '../validators/admin.validator';

export const listMasters = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  const result = await adminService.listMasters(req.query as unknown as AdminListMastersQuery);

  res.status(200).json({
    success: true,
    data: result,
  });
});

export const verifyMaster = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  const result = await adminService.verifyMaster(req.params.id, req.body as VerifyMasterInput);

  res.status(200).json({
    success: true,
    message: `Master verification status updated to ${result.master.verificationStatus}`,
    data: result,
  });
});

export const listOrders = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  const result = await adminService.listOrders(req.query as unknown as AdminListOrdersQuery);

  res.status(200).json({
    success: true,
    data: result,
  });
});

export const updateUserStatus = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  if (!req.user) {
    throw AppError.unauthorized('Authentication required', 'UNAUTHORIZED');
  }

  const { isActive } = req.body as UpdateUserStatusInput;
  const user = await adminService.updateUserStatus(req.params.id, req.user.id, isActive);

  res.status(200).json({
    success: true,
    message: isActive ? 'User activated successfully' : 'User deactivated successfully',
    data: { user },
  });
});

export const getStats = asyncHandler(async (_req: Request, res: Response): Promise<void> => {
  const stats = await adminService.getStats();

  res.status(200).json({
    success: true,
    data: { stats },
  });
});
