import { UserRole } from '@prisma/client';
import { Router } from 'express';
import * as offerController from '../controllers/offer.controller';
import * as orderController from '../controllers/order.controller';
import { authMiddleware, roleGuard } from '../middlewares/auth.middleware';
import { validate } from '../middlewares/validate.middleware';
import { createOfferSchema, offerOrderIdParamsSchema } from '../validators/offer.validator';
import {
  closeOrderSchema,
  confirmMatchSchema,
  createOrderSchema,
  myOrdersQuerySchema,
  orderFeedQuerySchema,
  orderIdParamsSchema,
} from '../validators/order.validator';

const router = Router();

router.use(authMiddleware);

// Static routes MUST be registered before /:id
router.post(
  '/',
  roleGuard(UserRole.CLIENT),
  validate({ body: createOrderSchema }),
  orderController.createOrder,
);
router.get(
  '/my',
  roleGuard(UserRole.CLIENT),
  validate({ query: myOrdersQuerySchema }),
  orderController.getMyOrders,
);
router.get(
  '/feed',
  roleGuard(UserRole.MASTER),
  validate({ query: orderFeedQuerySchema }),
  orderController.getOrdersFeed,
);

// Nested offer creation endpoint
router.post(
  '/:orderId/offers',
  roleGuard(UserRole.MASTER),
  validate({ params: offerOrderIdParamsSchema, body: createOfferSchema }),
  offerController.createOffer,
);

// Order detail & lifecycle routes
router.get('/:id', validate({ params: orderIdParamsSchema }), orderController.getOrderById);
router.patch(
  '/:id/close',
  roleGuard(UserRole.CLIENT),
  validate({ params: orderIdParamsSchema, body: closeOrderSchema }),
  orderController.closeOrder,
);
router.patch(
  '/:id/confirm-match',
  roleGuard(UserRole.CLIENT),
  validate({ params: orderIdParamsSchema, body: confirmMatchSchema }),
  orderController.confirmMatch,
);

export default router;
