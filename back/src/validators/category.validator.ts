import { z } from 'zod';

export const createCategorySchema = z.object({
  name: z
    .string({ required_error: 'Category name is required' })
    .trim()
    .min(2, 'Category name must be at least 2 characters')
    .max(100, 'Category name must be at most 100 characters'),
  slug: z
    .string({ required_error: 'Category slug is required' })
    .trim()
    .toLowerCase()
    .min(2, 'Category slug must be at least 2 characters')
    .max(100, 'Category slug must be at most 100 characters')
    .regex(
      /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
      'Slug must contain only lowercase letters, numbers, and hyphens',
    ),
  icon: z
    .string()
    .trim()
    .max(255, 'Icon must be at most 255 characters')
    .nullable()
    .optional(),
});

export type CreateCategoryInput = z.infer<typeof createCategorySchema>;
