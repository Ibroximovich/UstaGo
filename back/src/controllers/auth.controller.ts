import { Request, Response } from 'express';
import * as authService from '../services/auth.service';
import { AppError } from '../utils/appError';
import { asyncHandler } from '../utils/asyncHandler';
import {
  LoginInput,
  RegisterInput,
  TelegramAuthInput,
} from '../validators/auth.validator';

export const register = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  const result = await authService.registerUser(req.body as RegisterInput);

  res.status(201).json({
    success: true,
    message: 'User registered successfully',
    data: result,
  });
});

export const login = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  const result = await authService.loginUser(req.body as LoginInput);

  res.status(200).json({
    success: true,
    message: 'Login successful',
    data: result,
  });
});

export const telegram = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  const result = await authService.loginWithTelegram(req.body as TelegramAuthInput);

  res.status(200).json({
    success: true,
    message: 'Telegram login successful',
    data: result,
  });
});

export const me = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  if (!req.user) {
    throw AppError.unauthorized('Authentication required', 'UNAUTHORIZED');
  }

  const user = await authService.getCurrentUser(req.user.id);

  res.status(200).json({
    success: true,
    data: { user },
  });
});
