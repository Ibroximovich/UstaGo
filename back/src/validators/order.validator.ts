import { ComplaintReason, OrderStatus, PreferredTime } from '@prisma/client';
import { z } from 'zod';

// Multipart fields arrive as strings. Null and empty values are not zero coordinates.
const coordinate = (max: number) => z.union([z.number(), z.string().trim().min(1)])
  .pipe(z.coerce.number().min(-max).max(max)).optional();

const MAX_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

export const orderIdParamsSchema = z.object({
  id: z.string().uuid('Invalid order ID'),
});

export const createOrderSchema = z
  .object({
    type: z.enum(['BROADCAST','DIRECT']).default('BROADCAST'),
    targetMasterId: z.string().uuid().optional(),
    categoryId: z.string().uuid('Invalid categoryId'),
    requestId: z.string().uuid().optional(),
    title: z.string().trim().min(1, 'Muammoni tanlang.').max(180),
    description: z.string().trim().max(1000, 'Tavsif 1000 belgidan oshmasin.').default(''),
    // Only multipart file bytes can create an attachment, never a URL or another order's ID.
    images: z.array(z.never()).max(0).optional(),
    regionCode: z.string().regex(/^17\d{2}$/),
    districtCode: z.string().regex(/^17\d{5}(?:\d{3})?$/),
    address: z.string().trim().max(240).optional(),
    locationLat: coordinate(90),
    locationLng: coordinate(180),
    preferredTime: z.nativeEnum(PreferredTime).default(PreferredTime.NOW),
    requestedAt: z.string().datetime().optional(),
    expiresInHours: z.coerce
      .number()
      .min(1, 'expiresInHours must be at least 1 hour')
      .max(168, 'expiresInHours must be at most 168 hours (7 days)')
      .optional(),
    expiresAt: z
      .string()
      .datetime({ message: 'expiresAt must be a valid ISO datetime string' })
      .optional(),
  })
  .strict()
  .refine(data => data.type === 'DIRECT' ? !!data.targetMasterId && !!data.requestId : !data.targetMasterId,
    'Shaxsiy so‘rov uchun usta va so‘rov identifikatori kerak.')
  .refine(
    (data) =>
      (data.locationLat === undefined && data.locationLng === undefined) ||
      (data.locationLat !== undefined && data.locationLng !== undefined),
    {
      message: 'Both locationLat and locationLng must be provided together',
      path: ['locationLat'],
    },
  )
  .refine(
    (data) => {
      if (!data.expiresAt) return true;
      const target = new Date(data.expiresAt).getTime();
      const now = Date.now();
      return target > now && target <= now + MAX_TTL_MS;
    },
    {
      message: 'expiresAt must be in the future and within 7 days',
      path: ['expiresAt'],
    },
  );

export const myOrdersQuerySchema = z.object({
  status: z.nativeEnum(OrderStatus).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(12),
});

export const orderFeedQuerySchema = z.object({
  regionCode: z.string().regex(/^17\d{2}$/).optional(),
  districtCode: z.string().regex(/^17\d{5}(?:\d{3})?$/).optional(),
  district: z.string().trim().min(1).max(100).optional(),
  categoryId: z.string().uuid('Invalid categoryId').optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(12),
});

export const directActionSchema = z.object({
  action: z.enum(['DECLINE', 'REJECT', 'BROADCAST', 'CANCEL']),
  offerId: z.string().uuid().optional(),
}).strict().refine(data => (data.action === 'REJECT') === !!data.offerId, 'Taklifni tekshiring.');
export type DirectAction = z.infer<typeof directActionSchema>;

export const workActionSchema = z.object({
  action: z.enum(['REQUEST','WORKING','OBJECT','CONTINUE','NO_SHOW','UNABLE','RESTART']),
}).strict();

export const complaintSchema = z.object({
  reason: z.nativeEnum(ComplaintReason),
  comment: z.string().trim().max(500).optional(),
}).strict();

export type WorkAction = z.infer<typeof workActionSchema>['action'];
export type ComplaintInput = z.infer<typeof complaintSchema>;

export const closeOrderSchema = z.object({
  afterObjection: z.boolean().default(false),
  status: z.enum(['CANCELLED', 'COMPLETED'], {
    errorMap: () => ({ message: 'status must be either CANCELLED or COMPLETED' }),
  }),
});

export const shareSchema = z.object({
  shareContact: z.literal(true),
  shareLocation: z.literal(true),
  locationLat: z.number().finite().min(-90).max(90),
  locationLng: z.number().finite().min(-180).max(180),
  address: z.string().trim().max(240).optional(),
  landmark: z.string().trim().max(240).optional(),
}).strict();
export const scheduleSchema = z.object({ scheduledAt: z.string().datetime() }).strict();
export type ShareInput = z.infer<typeof shareSchema>;
export const confirmMatchSchema = shareSchema.extend({
  scheduledAt: z.string().datetime().optional(),
  offerId: z.string().uuid('Invalid offerId'),
});

export type CreateOrderInput = z.infer<typeof createOrderSchema>;
export type MyOrdersQuery = z.infer<typeof myOrdersQuerySchema>;
export type OrderFeedQuery = z.infer<typeof orderFeedQuerySchema>;
export type CloseOrderInput = z.infer<typeof closeOrderSchema>;
export type ConfirmMatchInput = z.infer<typeof confirmMatchSchema>;
