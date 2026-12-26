import { UserRole } from '@prisma/client';
import { Router } from 'express';
import * as categoryController from '../controllers/category.controller';
import { authMiddleware, roleGuard } from '../middlewares/auth.middleware';
import { validate } from '../middlewares/validate.middleware';
import { createCategorySchema } from '../validators/category.validator';

const router = Router();

router.get('/', categoryController.listCategories);
router.post(
  '/',
  authMiddleware,
  roleGuard(UserRole.ADMIN),
  validate(createCategorySchema),
  categoryController.createCategory,
);

export default router;
