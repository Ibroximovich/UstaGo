import { Request, Response } from 'express';
import { getOrderPhoto } from '../services/orderPhoto.service';
import * as workService from '../services/work.service';
import * as orderService from '../services/order.service';
import { AppError } from '../utils/appError';
import { asyncHandler } from '../utils/asyncHandler';
import {
  CloseOrderInput,
  ConfirmMatchInput,
  CreateOrderInput,
  MyOrdersQuery,
  OrderFeedQuery,
} from '../validators/order.validator';

export const createOrder = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  if (!req.user) {
    throw AppError.unauthorized('Authentication required', 'UNAUTHORIZED');
  }

  const order = await orderService.createOrder(req.user.id, req.body as CreateOrderInput, req.files as Express.Multer.File[] | undefined);

  res.status(201).json({
    success: true,
    message: 'E’lon muvaffaqiyatli joylashtirildi.',
    data: { order },
  });
});

export const orderPhoto = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  if (!req.user) throw AppError.unauthorized();
  const bytes = await getOrderPhoto(req.params.id, req.params.imageId, req.user);
  res.set('Cache-Control', 'private, no-store').type('image/webp').send(bytes);
});

export const getMyOrders = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  if (!req.user) {
    throw AppError.unauthorized('Authentication required', 'UNAUTHORIZED');
  }

  const result = await orderService.listMyOrders(
    req.user.id,
    req.query as unknown as MyOrdersQuery,
  );

  res.status(200).json({
    success: true,
    data: result,
  });
});

export const getOrdersFeed = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  if (!req.user) {
    throw AppError.unauthorized('Authentication required', 'UNAUTHORIZED');
  }

  const result = await orderService.getOrdersFeed(
    req.user.id,
    req.query as unknown as OrderFeedQuery,
  );

  res.status(200).json({
    success: true,
    data: result,
  });
});

export const getOrderById = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  if (!req.user) {
    throw AppError.unauthorized('Authentication required', 'UNAUTHORIZED');
  }

  res.set('Cache-Control', 'private, no-store');
  const order = await orderService.getOrderById(req.params.id, req.user, req.query.preview === '1');

  res.status(200).json({
    success: true,
    data: { order },
  });
});

export const directAction = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  if (!req.user) throw AppError.unauthorized();
  await orderService.directAction(req.params.id, req.user.id, req.body);
  res.json({ success: true, data: { id: req.params.id } });
});

export const workAction = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  if (!req.user) throw AppError.unauthorized();
  const data = await workService.workAction(req.params.id, req.user.id, req.body.action);
  res.json({ success: true, data });
});

export const complain = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  if (!req.user) throw AppError.unauthorized();
  const data = await workService.complain(req.params.id, req.user.id, req.body);
  res.status(201).json({ success: true, data });
});

export const closeOrder = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  if (!req.user) {
    throw AppError.unauthorized('Authentication required', 'UNAUTHORIZED');
  }

  const { status, afterObjection } = req.body as CloseOrderInput;
  const order = await orderService.closeOrder(req.params.id, req.user.id, status, afterObjection);

  res.status(200).json({
    success: true,
    message: `Order status updated to ${status}`,
    data: { order },
  });
});

export const shareContact = asyncHandler(async (req, res) => {
  await workService.shareContact(req.params.id, req.user!.id, req.body);
  res.json({success:true});
});
export const reschedule = asyncHandler(async (req, res) => {
  await workService.reschedule(req.params.id, req.user!.id, req.body.scheduledAt);
  res.json({success:true});
});

export const confirmMatch = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  if (!req.user) {
    throw AppError.unauthorized('Authentication required', 'UNAUTHORIZED');
  }

  const order = await orderService.confirmMatch(req.params.id, req.user.id, req.body as ConfirmMatchInput);

  res.status(200).json({
    success: true,
    message: 'Master offer accepted and order matched successfully',
    data: { order },
  });
});
