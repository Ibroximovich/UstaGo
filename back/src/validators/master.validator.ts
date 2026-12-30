import { z } from 'zod';

const optionalBooleanQuerySchema = z
  .enum(['true', 'false'])
  .transform((value) => value === 'true')
  .optional();

const imageUrlSchema = z
  .string()
  .trim()
  .max(500, 'Image URL must be at most 500 characters')
  .refine(
    (url) =>
      url.startsWith('http://') || url.startsWith('https://') || url.startsWith('/uploads/'),
    {
      message: 'Image URL must start with http://, https://, or /uploads/',
    },
  );

export const masterIdParamsSchema = z.object({
  id: z.string().uuid('Invalid master profile ID'),
});

export const listMastersQuerySchema = z.object({
  categoryId: z.string().uuid('Invalid categoryId').optional(),
  categorySlug: z.string().trim().min(1).max(100).toLowerCase().optional(),
  regionCode: z.string().regex(/^17\d{2}$/).optional(),
  districtCode: z.string().regex(/^17\d{5}(?:\d{3})?$/).optional(),
  district: z.string().trim().min(1).max(100).optional(),
  isAvailable: optionalBooleanQuerySchema,
  minRating: z.coerce
    .number()
    .min(0, 'minRating must be at least 0')
    .max(5, 'minRating must be at most 5')
    .optional(),
  search: z.string().trim().min(1).max(120).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(12),
});

export const updateMasterProfileSchema = z
  .object({
    fullName: z.string().trim().min(2).max(120).optional(),
    avatarUrl: imageUrlSchema.nullable().optional(),
    bio: z.string().trim().max(2000, 'Bio must be at most 2000 characters').nullable().optional(),
    experienceYears: z
      .number()
      .int('Experience years must be an integer')
      .min(0, 'Experience years cannot be negative')
      .max(70, 'Experience years must be at most 70').nullable()
      .optional(),
    regionCode: z.string().regex(/^17\d{2}$/).optional(),
    districtCodes: z.array(z.string().regex(/^17\d{5}(?:\d{3})?$/)).min(1).max(40).optional(),
    portfolioImages: z
      .array(imageUrlSchema)
      .max(20, 'You can upload at most 20 portfolio images')
      .optional(),
    categoryIds: z
      .array(z.string().uuid('Each categoryId must be a valid UUID'))
      .max(20, 'You can select at most 20 categories')
      .transform((ids) => Array.from(new Set(ids)))
      .optional(),
  })
  .strict()
  .refine(data => !!data.regionCode === !!data.districtCodes, 'Viloyat va hududlarni birga tanlang.')
  .refine(
    (data) =>
      data.fullName !== undefined ||
      data.avatarUrl !== undefined ||
      data.bio !== undefined ||
      data.experienceYears !== undefined ||
      data.districtCodes !== undefined ||
      data.portfolioImages !== undefined ||
      data.categoryIds !== undefined,
    {
      message: 'At least one field must be provided for profile update',
    },
  );

export const updateMasterAvailabilitySchema = z.object({
  isAvailable: z.boolean({ required_error: 'isAvailable boolean is required' }),
  locationLat: z.number().min(-90).max(90).optional(),
  locationLng: z.number().min(-180).max(180).optional(),
}).refine(data => (data.locationLat === undefined) === (data.locationLng === undefined), {
  message: 'Kenglik va uzunlik birga yuborilishi kerak.',
});

export type ListMastersQuery = z.infer<typeof listMastersQuerySchema>;
export type UpdateMasterProfileInput = z.infer<typeof updateMasterProfileSchema>;
export type UpdateMasterAvailabilityInput = z.infer<typeof updateMasterAvailabilitySchema>;
