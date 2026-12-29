import { z } from 'zod';
import { normalizePhone } from '../utils/phone';

const phoneSchema = z
  .string({ required_error: 'Phone number is required' })
  .trim()
  .transform(normalizePhone)
  .refine((value) => /^\+[1-9]\d{8,14}$/.test(value), {
    message: 'Phone number must be in valid international format (e.g. +998901234567)',
  });

export const registerSchema = z.object({
  fullName: z
    .string({ required_error: 'Full name is required' })
    .trim()
    .min(2, 'Full name must be at least 2 characters')
    .max(120, 'Full name must be at most 120 characters'),
  phone: phoneSchema,
  password: z
    .string({ required_error: 'Password is required' })
    .min(6, 'Password must be at least 6 characters')
    .max(128, 'Password must be at most 128 characters'),
  role: z.enum(['CLIENT', 'MASTER'], {
    errorMap: () => ({ message: 'Role must be either CLIENT or MASTER' }),
  }),
});

export const loginSchema = z.object({
  phone: phoneSchema,
  password: z
    .string({ required_error: 'Password is required' })
    .min(1, 'Password is required'),
});

export const refreshTokenSchema = z.object({
  refreshToken: z
    .string({ required_error: 'refreshToken is required' })
    .trim()
    .min(10, 'Invalid refreshToken'),
});

export const logoutSchema = z.object({
  refreshToken: z.string().trim().min(10).optional(),
});

export const telegramAuthSchema = z.object({
  initData: z
    .string({ required_error: 'initData is required' })
    .trim()
    .min(1, 'initData is required').max(16384),
});

export const telegramLinkSchema = telegramAuthSchema.extend({
  password: z.string().min(1).max(128),
  consent: z.literal(true),
}).strict();
export const modeSchema = z.object({ mode: z.enum(['CLIENT', 'MASTER']) }).strict();
export type TelegramLinkInput = z.infer<typeof telegramLinkSchema>;

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type RefreshTokenInput = z.infer<typeof refreshTokenSchema>;
export type LogoutInput = z.infer<typeof logoutSchema>;
export type TelegramAuthInput = z.infer<typeof telegramAuthSchema>;
