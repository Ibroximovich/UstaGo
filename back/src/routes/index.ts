import { Router } from 'express';
import { regions } from '../services/areas.service';
import { asyncHandler } from '../utils/asyncHandler';
import adminRoutes from './admin.routes';
import authRoutes from './auth.routes';
import categoryRoutes from './category.routes';
import healthRoutes from './health.routes';
import masterRoutes from './master.routes';
import offerRoutes from './offer.routes';
import orderRoutes from './order.routes';
import reviewRoutes from './review.routes';
import telegramRoutes from './telegram.routes';
import uploadRoutes from './upload.routes';
import userRoutes from './user.routes';

const router = Router();

router.get('/regions', asyncHandler(async (_req, res) => {
  res.json({ success: true, data: { regions: await regions() } });
}));
router.use('/health', healthRoutes);
router.use('/auth', authRoutes);
router.use('/users', userRoutes);
router.use('/uploads', uploadRoutes);
router.use('/categories', categoryRoutes);
router.use('/masters', masterRoutes);
router.use('/orders', orderRoutes);
router.use('/offers', offerRoutes);
router.use('/reviews', reviewRoutes);
router.use('/admin', adminRoutes);
router.use('/telegram', telegramRoutes);

export default router;
