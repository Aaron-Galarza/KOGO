import { Router } from 'express';
import usersRoutes from '../modules/users/users.routes';
import productsRoutes from '../modules/products/products.routes';
import categoriesRoutes from '../modules/categories/categories.routes';
import additionalsRoutes from '../modules/additionals/additionals.routes';
import optionsRoutes from '../modules/options/options.routes';
import optionGroupsRoutes from '../modules/option-groups/optionGroups.routes';
import ordersRoutes from '../modules/orders/orders.routes';
import paymentsRoutes from '../modules/payments/payments.routes';
import couponsRoutes from '../modules/coupons/coupons.routes';
import configRoutes from '../modules/config/config.routes';
import bannersRoutes from '../modules/banners/banners.routes';
import analyticsRoutes from '../modules/analytics/analytics.routes';
import galleryRoutes from '../modules/gallery/gallery.routes';
import deliveryRoutes from '../modules/delivery/delivery.routes';
import geocodingRoutes from '../modules/geocoding/geocoding.routes';
import tablesRoutes from '../modules/tables/tables.routes';
import reservationsRoutes from '../modules/reservations/reservations.routes';
import reviewsRoutes from '../modules/reviews/reviews.routes';

const router = Router();

router.use('/users', usersRoutes);
router.use('/products', productsRoutes);
router.use('/categories', categoriesRoutes);
router.use('/additionals', additionalsRoutes);
router.use('/options', optionsRoutes);
router.use('/option-groups', optionGroupsRoutes);
router.use('/orders', ordersRoutes);
router.use('/payments', paymentsRoutes);
router.use('/coupons', couponsRoutes);
router.use('/config', configRoutes);
router.use('/banners', bannersRoutes);
router.use('/analytics', analyticsRoutes);
router.use('/gallery', galleryRoutes);
router.use('/delivery', deliveryRoutes);
router.use('/geocoding', geocodingRoutes);
router.use('/tables', tablesRoutes);
router.use('/reservations', reservationsRoutes);
router.use('/reviews', reviewsRoutes);

router.get('/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date() });
});

export default router;
