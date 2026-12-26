import { api } from './api';
import type { Category, CreateCategoryRequest } from '@/types';

export async function getCategories(): Promise<Category[]> {
  const response = await api.get<{ categories: Category[] }>('/categories', {
    skipAuth: true,
  });
  return response.data.categories;
}

export async function createCategory(payload: CreateCategoryRequest): Promise<Category> {
  const response = await api.post<{ category: Category }>('/categories', payload);
  return response.data.category;
}
