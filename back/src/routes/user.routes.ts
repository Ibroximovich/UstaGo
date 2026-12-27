import { Router } from 'express';
import * as userController from '../controllers/user.controller';
import { authMiddleware } from '../middlewares/auth.middleware';
import { validate } from '../middlewares/validate.middleware';
import { updateMyUserSchema } from '../validators/user.validator';

const router = Router();

router.use(authMiddleware);

router.patch('/me', validate({ body: updateMyUserSchema }), userController.updateMe);

export default router;
