import { OrderStatus, PreferredTime } from '@prisma/client';
import { z } from 'zod';

const imageUrlSchema = z
  .string()
  .trim()
  .url('Each image must be a valid URL')
  .max(500, 'Image URL must be at most 500 characters')
  .refine((url) => url.startsWith('http://') || url.startsWith('https://'), {
    message: 'Image URL must start with http:// or https://',
  });

const MAX_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

export const orderIdParamsSchema = z.object({
  id: z.string().uuid('Invalid order ID'),
});

export const createOrderSchema = z
  .object({
    categoryId: z.string().uuid('Invalid categoryId'),
    title: z
      .string({ required_error: 'Title is required' })
      .trim()
      .min(3, 'Title must be at least 3 characters')
      .max(180, 'Title must be at most 180 characters'),
    description: z
      .string({ required_error: 'Description is required' })
      .trim()
      .min(10, 'Description must be at least 10 characters')
      .max(3000, 'Description must be at most 3000 characters'),
    images: z.array(imageUrlSchema).max(10, 'At most 10 images are allowed').default([]),
    district: z
      .string({ required_error: 'District is required' })
      .trim()
      .min(2, 'District must be at least 2 characters')
      .max(100, 'District must be at most 100 characters'),
    locationLat: z.coerce.number().min(-90).max(90).optional(),
    locationLng: z.coerce.number().min(-180).max(180).optional(),
    preferredTime: z.nativeEnum(PreferredTime).default(PreferredTime.TODAY),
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
  district: z.string().trim().min(1).max(100).optional(),
  categoryId: z.string().uuid('Invalid categoryId').optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(12),
});

export const closeOrderSchema = z.object({
  status: z.enum(['CANCELLED', 'COMPLETED'], {
    errorMap: () => ({ message: 'status must be either CANCELLED or COMPLETED' }),
  }),
});

export const confirmMatchSchema = z.object({
  offerId: z.string().uuid('Invalid offerId'),
});

export type CreateOrderInput = z.infer<typeof createOrderSchema>;
export type MyOrdersQuery = z.infer<typeof myOrdersQuerySchema>;
export type OrderFeedQuery = z.infer<typeof orderFeedQuerySchema>;
export type CloseOrderInput = z.infer<typeof closeOrderSchema>;
export type ConfirmMatchInput = z.infer<typeof confirmMatchSchema>;
