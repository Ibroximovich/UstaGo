import { OrderStatus, UserRole, VerificationStatus } from '@prisma/client';
import { z } from 'zod';

const optionalBooleanQuerySchema = z
  .enum(['true', 'false'])
  .transform((value) => value === 'true')
  .optional();

export const adminIdParamsSchema = z.object({
  id: z.string().uuid('Invalid resource ID'),
});

export const adminListMastersQuerySchema = z.object({
  profileId: z.string().uuid().optional(),
  status: z.nativeEnum(VerificationStatus).or(z.literal('OVERDUE')).optional(),
  search: z.string().trim().min(1).max(120).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export const adminListUsersQuerySchema = adminListMastersQuerySchema
  .pick({ search: true, page: true, limit: true })
  .extend({
    role: z.nativeEnum(UserRole).optional(),
    hasMasterProfile: optionalBooleanQuerySchema,
    isActive: optionalBooleanQuerySchema,
  });
export type AdminListUsersQuery = z.infer<typeof adminListUsersQuerySchema>;

export const verifyMasterSchema = z.object({
  status: z.enum(['APPROVED', 'REJECTED', 'BLOCKED', 'UNBLOCKED']),
  revision: z.number().int().nonnegative(),
  reason: z
    .string()
    .trim()
    .max(500, 'Reason must be at most 500 characters')
    .nullable()
    .optional(),
}).refine(d => !['BLOCKED','REJECTED'].includes(d.status) || !!d.reason, {
  message: 'Rad etish va bloklash uchun sabab yozing.', path: ['reason'],
});

export const adminListOrdersQuerySchema = z.object({
  status: z.nativeEnum(OrderStatus).optional(),
  categoryId: z.string().uuid('Invalid categoryId').optional(),
  regionCode: z.string().regex(/^17\d{2}$/).optional(),
  districtCode: z.string().regex(/^17\d{5}(?:\d{3})?$/).optional(),
  district: z.string().trim().min(1).max(100).optional(),
  unansweredOnly: optionalBooleanQuerySchema,
  attentionOnly: optionalBooleanQuerySchema,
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
