import { Request, Response } from 'express';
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

  const order = await orderService.createOrder(req.user.id, req.body as CreateOrderInput);

  res.status(201).json({
    success: true,
    message: 'Order created successfully',
    data: { order },
  });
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

  const order = await orderService.getOrderById(req.params.id, req.user);

  res.status(200).json({
    success: true,
    data: { order },
  });
});

export const closeOrder = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  if (!req.user) {
    throw AppError.unauthorized('Authentication required', 'UNAUTHORIZED');
  }

  const { status } = req.body as CloseOrderInput;
  const order = await orderService.closeOrder(req.params.id, req.user.id, status);

  res.status(200).json({
    success: true,
    message: `Order status updated to ${status}`,
    data: { order },
  });
});

export const confirmMatch = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  if (!req.user) {
    throw AppError.unauthorized('Authentication required', 'UNAUTHORIZED');
  }

  const { offerId } = req.body as ConfirmMatchInput;
  const order = await orderService.confirmMatch(req.params.id, req.user.id, offerId);

  res.status(200).json({
    success: true,
    message: 'Master offer accepted and order matched successfully',
    data: { order },
  });
});
