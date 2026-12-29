import { z } from 'zod';

const imageUrlOrPathSchema = z
  .string()
  .trim()
  .max(500, 'Image URL must be at most 500 characters')
  .refine(
    (value) =>
      value.startsWith('http://') ||
      value.startsWith('https://') ||
      value.startsWith('/uploads/'),
    {
      message: 'Image URL must start with http://, https://, or /uploads/',
    },
  );

export const updateMyUserSchema = z
  .object({
    fullName: z
      .string()
      .trim()
      .min(2, 'Full name must be at least 2 characters')
      .max(120, 'Full name must be at most 120 characters')
      .optional(),
    avatarUrl: imageUrlOrPathSchema.nullable().optional(),
  })
  .strict()
  .refine((data) => data.fullName !== undefined || data.avatarUrl !== undefined, {
    message: 'At least one field must be provided for update',
  });

export type UpdateMyUserInput = z.infer<typeof updateMyUserSchema>;
