import { Request, Response } from 'express';
import * as categoryService from '../services/category.service';
import { asyncHandler } from '../utils/asyncHandler';
import { CreateCategoryInput } from '../validators/category.validator';

export const listCategories = asyncHandler(async (_req: Request, res: Response): Promise<void> => {
  const categories = await categoryService.listActiveCategories();

  res.status(200).json({
    success: true,
    data: { categories },
  });
});

export const createCategory = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  const category = await categoryService.createCategory(req.body as CreateCategoryInput);

  res.status(201).json({
    success: true,
    message: 'Category created successfully',
    data: { category },
  });
});
