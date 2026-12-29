import { OfferStatus } from '@prisma/client';
import { z } from 'zod';

export const offerOrderIdParamsSchema = z.object({
  orderId: z.string().uuid('Invalid orderId'),
});

export const offerIdParamsSchema = z.object({
  id: z.string().uuid('Invalid offer ID'),
});

export const createOfferSchema = z.object({
  sharePhone: z.boolean().default(false),
  proposedPrice: z.coerce
    .number({ required_error: 'proposedPrice is required' })
    .positive('proposedPrice must be greater than 0')
    .max(999_999_999.99, 'proposedPrice is too large'),
  estimatedArrival: z
    .string({ required_error: 'estimatedArrival is required' })
    .trim()
    .min(2, 'estimatedArrival must be at least 2 characters')
    .max(120, 'estimatedArrival must be at most 120 characters'),
  comment: z
    .string()
    .trim()
    .max(1000, 'Comment must be at most 1000 characters')
    .nullable()
    .optional(),
});

export const myOffersQuerySchema = z.object({
  status: z.nativeEnum(OfferStatus).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(12),
});

export type CreateOfferInput = z.infer<typeof createOfferSchema>;
export type MyOffersQuery = z.infer<typeof myOffersQuerySchema>;
