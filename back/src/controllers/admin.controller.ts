import { Request, Response } from 'express';
import * as adminService from '../services/admin.service';
import { AppError } from '../utils/appError';
import { asyncHandler } from '../utils/asyncHandler';
import {
  AdminListMastersQuery,
  AdminListOrdersQuery,
  AdminListUsersQuery,
  UpdateUserStatusInput,
  VerifyMasterInput,
} from '../validators/admin.validator';

export const listComplaints = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  res.json({ success: true, data: await adminService.listComplaints(Number(req.query.page),req.query.id as string | undefined) });
});

export const resolveComplaint = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  if (!req.user) throw AppError.unauthorized();
  await adminService.resolveComplaint(req.params.id, req.user.id, req.body.adminNote);
  res.json({ success: true, data: { id: req.params.id } });
});

export const listMasters = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  const result = await adminService.listMasters(req.query as unknown as AdminListMastersQuery);

  res.status(200).json({
    success: true,
    data: result,
  });
});

export const verifyMaster = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  const result = await adminService.verifyMaster(req.params.id, req.body as VerifyMasterInput, req.user!.id);

  res.status(200).json({
    success: true,
    message: 'Ariza holati yangilandi.',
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

export const listUsers = asyncHandler(async (req: Request, res: Response) => {
  const data = await adminService.listUsers(req.query as unknown as AdminListUsersQuery);
  res.json({ success: true, data });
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
