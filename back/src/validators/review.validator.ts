import { z } from 'zod';

export const createReviewSchema = z.object({
  orderId: z.string().uuid('Invalid orderId'),
  rating: z
    .number({ required_error: 'Rating is required' })
    .int('Rating must be an integer between 1 and 5')
    .min(1, 'Rating must be at least 1')
    .max(5, 'Rating must be at most 5'),
  comment: z
    .string()
    .trim()
    .max(1000, 'Comment must be at most 1000 characters')
    .nullable()
    .optional(),
});

export const masterReviewsParamsSchema = z.object({
  masterId: z.string().uuid('Invalid masterId'),
});

export const masterReviewsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(10),
});

export type CreateReviewInput = z.infer<typeof createReviewSchema>;
export type MasterReviewsQuery = z.infer<typeof masterReviewsQuerySchema>;
