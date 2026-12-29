import { orderProblems } from '../config/orderProblems';
import { prisma } from '../config/prisma';
import { AppError } from '../utils/appError';
import { CreateCategoryInput } from '../validators/category.validator';

const categorySelect = {
  id: true,
  name: true,
  slug: true,
  icon: true,
  isActive: true,
  createdAt: true,
  updatedAt: true,
} as const;

export async function listActiveCategories() {
  const categories = await prisma.category.findMany({
    where: { isActive: true },
    select: categorySelect,
    orderBy: { name: 'asc' },
  });
  return categories.map(category => ({ ...category, problems: orderProblems(category.slug) }));
}

export async function createCategory(input: CreateCategoryInput) {
  const existing = await prisma.category.findUnique({
    where: { slug: input.slug },
    select: { id: true },
  });

  if (existing) {
    throw AppError.conflict(
      `Category with slug "${input.slug}" already exists`,
      'CATEGORY_SLUG_EXISTS',
    );
  }

  return prisma.category.create({
    data: {
      name: input.name,
      slug: input.slug,
      icon: input.icon ?? null,
      isActive: true,
    },
    select: categorySelect,
  });
}
