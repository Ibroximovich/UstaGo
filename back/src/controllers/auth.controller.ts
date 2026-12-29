import { Request, Response } from 'express';
import * as authService from '../services/auth.service';
import { verifyAccessToken } from '../utils/jwt';
import { AppError } from '../utils/appError';
import { asyncHandler } from '../utils/asyncHandler';
import {
  LoginInput,
  LogoutInput,
  RefreshTokenInput,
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

export const refresh = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  const { refreshToken } = req.body as RefreshTokenInput;
  const result = await authService.refreshAuthSession(refreshToken);

  res.status(200).json({
    success: true,
    message: 'Session refreshed successfully',
    data: result,
  });
});

export const logout = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  const { refreshToken } = (req.body ?? {}) as LogoutInput;
  const bearer = req.headers.authorization?.match(/^Bearer (\S+)$/i)?.[1];
  if (!bearer && !refreshToken) throw AppError.unauthorized('Sessiya tokeni kerak.', 'MISSING_TOKEN');
  let sid: string | undefined;
  if (bearer) {
    try { sid = verifyAccessToken(bearer).sid; }
    catch (error) { if (!refreshToken) throw error; }
  }
  await authService.logoutUser(refreshToken, sid);

  res.status(200).json({
    success: true,
    message: 'Logged out successfully',
  });
});

export const telegramAuth = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  const { initData } = req.body as TelegramAuthInput;
  const result = await authService.loginWithTelegram(initData);

  res.status(200).json({
    success: true,
    message: 'Telegram login successful',
    data: result,
  });
});

export const linkTelegram = asyncHandler(async (req, res) => {
  const data = await authService.linkTelegram(req.body);
  res.json({ success: true, data });
});

export const changeMode = asyncHandler(async (req, res) => {
  if (!req.user) throw AppError.unauthorized();
  const user = await authService.changeMode(req.user.id, req.body.mode);
  res.json({ success: true, data: { user } });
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
