import { z } from 'zod';
import { orderUpload } from './upload.routes';
import { UserRole } from '@prisma/client';
import { Router } from 'express';
import * as offerController from '../controllers/offer.controller';
import * as orderController from '../controllers/order.controller';
import { authMiddleware, requireVerifiedPhone, roleGuard } from '../middlewares/auth.middleware';
import { validate } from '../middlewares/validate.middleware';
import { createOfferSchema, offerOrderIdParamsSchema } from '../validators/offer.validator';
import {
  closeOrderSchema, workActionSchema, complaintSchema,
  directActionSchema,
  confirmMatchSchema, shareSchema, scheduleSchema,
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
  requireVerifiedPhone,
  orderUpload,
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
  requireVerifiedPhone,
  validate({ params: offerOrderIdParamsSchema, body: createOfferSchema }),
  offerController.createOffer,
);

// Order detail & lifecycle routes
router.get('/:id/images/:imageId',
  validate({ params: orderIdParamsSchema.extend({ imageId: z.string().uuid() }) }),
  orderController.orderPhoto,
);
router.get('/:id', validate({ params: orderIdParamsSchema }), orderController.getOrderById);
router.patch('/:id/contact', roleGuard(UserRole.CLIENT), requireVerifiedPhone,
  validate({ params: orderIdParamsSchema, body: shareSchema }), orderController.shareContact);
router.patch('/:id/schedule', roleGuard(UserRole.CLIENT), requireVerifiedPhone,
  validate({ params: orderIdParamsSchema, body: scheduleSchema }), orderController.reschedule);
router.patch('/:id/work', roleGuard(UserRole.CLIENT), requireVerifiedPhone,
  validate({ params: orderIdParamsSchema, body: workActionSchema }), orderController.workAction);
router.post('/:id/complaints', roleGuard(UserRole.CLIENT),
  validate({ params: orderIdParamsSchema, body: complaintSchema }), orderController.complain);
router.patch('/:id/direct', roleGuard(UserRole.CLIENT), requireVerifiedPhone,
  validate({ params: orderIdParamsSchema, body: directActionSchema }), orderController.directAction);
router.patch(
  '/:id/close',
  roleGuard(UserRole.CLIENT),
  validate({ params: orderIdParamsSchema, body: closeOrderSchema }),
  orderController.closeOrder,
);
router.patch(
  '/:id/confirm-match', requireVerifiedPhone,
  roleGuard(UserRole.CLIENT),
  validate({ params: orderIdParamsSchema, body: confirmMatchSchema }),
  orderController.confirmMatch,
);

export default router;
