import { Router } from 'express';
import { asyncHandler } from '../../utils/asyncHandler';
import { sendSuccess } from '../../utils/response';
import { protect, isAdmin } from '../../middlewares/auth.middleware';
import { validateRequest } from '../../middlewares/validate.middleware';
import { TablesService } from './tables.service';
import {
  zoneInput,
  furnitureInput,
  furnitureUpdate,
  layoutInput,
} from './tables.schema';

const router = Router();
router.use(protect, isAdmin);
router.get(
  '/zones',
  asyncHandler(async (_req, res) => {
    sendSuccess(res, await TablesService.zones());
  }),
);
router.post(
  '/zones',
  validateRequest(zoneInput),
  asyncHandler(async (req, res) => {
    sendSuccess(res, await TablesService.createZone(req.body), 201);
  }),
);
router.put(
  '/zones/:id',
  validateRequest(zoneInput.partial()),
  asyncHandler(async (req, res) => {
    sendSuccess(
      res,
      await TablesService.updateZone(String(req.params.id), req.body),
    );
  }),
);
router.delete(
  '/zones/:id',
  asyncHandler(async (req, res) => {
    sendSuccess(res, await TablesService.removeZone(String(req.params.id)));
  }),
);
router.get(
  '/zones/:id/furniture',
  asyncHandler(async (req, res) => {
    sendSuccess(res, await TablesService.furniture(String(req.params.id)));
  }),
);
router.put(
  '/zones/:id/layout',
  validateRequest(layoutInput),
  asyncHandler(async (req, res) => {
    sendSuccess(
      res,
      await TablesService.saveLayout(String(req.params.id), req.body.items),
    );
  }),
);
router.post(
  '/furniture',
  validateRequest(furnitureInput),
  asyncHandler(async (req, res) => {
    sendSuccess(res, await TablesService.createFurniture(req.body), 201);
  }),
);
router.put(
  '/furniture/:id',
  validateRequest(furnitureUpdate),
  asyncHandler(async (req, res) => {
    sendSuccess(
      res,
      await TablesService.updateFurniture(String(req.params.id), req.body),
    );
  }),
);
router.delete(
  '/furniture/:id',
  asyncHandler(async (req, res) => {
    sendSuccess(
      res,
      await TablesService.removeFurniture(String(req.params.id)),
    );
  }),
);
router.get(
  '/furniture/:id/orders',
  asyncHandler(async (req, res) => {
    sendSuccess(res, await TablesService.orders(String(req.params.id)));
  }),
);
export default router;
