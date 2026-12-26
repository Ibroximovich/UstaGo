import { OrderStatus, VerificationStatus } from '@prisma/client';
import { z } from 'zod';

const optionalBooleanQuerySchema = z
  .enum(['true', 'false'])
  .transform((value) => value === 'true')
  .optional();

export const adminIdParamsSchema = z.object({
  id: z.string().uuid('Invalid resource ID'),
});

export const adminListMastersQuerySchema = z.object({
  status: z.nativeEnum(VerificationStatus).optional(),
  search: z.string().trim().min(1).max(120).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export const verifyMasterSchema = z.object({
  status: z.enum(['APPROVED', 'REJECTED', 'BLOCKED'], {
    errorMap: () => ({ message: 'status must be APPROVED, REJECTED, or BLOCKED' }),
  }),
  reason: z
    .string()
    .trim()
    .max(500, 'Reason must be at most 500 characters')
    .nullable()
    .optional(),
});

export const adminListOrdersQuerySchema = z.object({
  status: z.nativeEnum(OrderStatus).optional(),
  categoryId: z.string().uuid('Invalid categoryId').optional(),
  district: z.string().trim().min(1).max(100).optional(),
  unansweredOnly: optionalBooleanQuerySchema,
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export const updateUserStatusSchema = z.object({
  isActive: z.boolean({ required_error: 'isActive boolean is required' }),
});

export type AdminListMastersQuery = z.infer<typeof adminListMastersQuerySchema>;
export type VerifyMasterInput = z.infer<typeof verifyMasterSchema>;
export type AdminListOrdersQuery = z.infer<typeof adminListOrdersQuerySchema>;
export type UpdateUserStatusInput = z.infer<typeof updateUserStatusSchema>;
