import { Router } from "express";
import mongoose from "mongoose";
import { z } from "zod";
import { protect, isAdmin } from "../../middlewares/auth.middleware";
import { validateRequest } from "../../middlewares/validate.middleware";
import { asyncHandler } from "../../utils/asyncHandler";
import { sendSuccess } from "../../utils/response";
import { AppError } from "../../utils/appError";
import { ReservationsService } from "./reservations.service";
import {
  reservationInput,
  reservationEditInput,
  reservationConfigInput,
  reservationStatusInput,
  availabilityInput,
  calendarInput,
  adminListInput,
} from "./reservations.schema";
import {
  reservationLimiter,
  reservationReadLimiter,
} from "../../middlewares/rateLimit.middleware";

const router = Router();
function pathId(value: unknown): string {
  const id = String(value);
  if (!mongoose.isValidObjectId(id)) throw new AppError("Id inválido", 400);
  return id;
}
function query<T>(schema: z.ZodType<T>, input: unknown): T {
  const parsed = schema.safeParse(input);
  if (!parsed.success)
    throw new AppError(
      parsed.error.issues[0]?.message || "Parámetros inválidos",
      400,
    );
  return parsed.data;
}

router.get(
  "/calendar",
  reservationReadLimiter,
  asyncHandler(async (req, res) => {
    const { month, people } = query(calendarInput, req.query);
    sendSuccess(res, await ReservationsService.calendar(month, people));
  }),
);

router.get(
  "/availability",
  reservationReadLimiter,
  asyncHandler(async (req, res) => {
    const { date, people, time } = query(availabilityInput, req.query);
    sendSuccess(
      res,
      await ReservationsService.availability(date, people, time),
    );
  }),
);
router.post(
  "/",
  reservationLimiter,
  validateRequest(reservationInput),
  asyncHandler(async (req, res) => {
    sendSuccess(res, await ReservationsService.create(req.body), 201);
  }),
);

router.use("/admin", protect, isAdmin);
router.get(
  "/admin/availability",
  asyncHandler(async (req, res) => {
    const { date, people, time } = query(availabilityInput, req.query);
    sendSuccess(
      res,
      await ReservationsService.availability(date, people, time, true),
    );
  }),
);
router.get(
  "/admin/config",
  asyncHandler(async (_req, res) =>
    sendSuccess(res, await ReservationsService.configuration()),
  ),
);
router.put(
  "/admin/config",
  validateRequest(reservationConfigInput),
  asyncHandler(async (req, res) =>
    sendSuccess(res, await ReservationsService.updateConfig(req.body)),
  ),
);
router.get(
  "/admin",
  asyncHandler(async (req, res) =>
    sendSuccess(
      res,
      await ReservationsService.list(query(adminListInput, req.query)),
    ),
  ),
);
router.post(
  "/admin",
  validateRequest(reservationInput),
  asyncHandler(async (req, res) =>
    sendSuccess(res, await ReservationsService.create(req.body, true), 201),
  ),
);
router.put(
  "/admin/:id",
  validateRequest(reservationEditInput),
  asyncHandler(async (req, res) =>
    sendSuccess(
      res,
      await ReservationsService.edit(pathId(req.params.id), req.body),
    ),
  ),
);
router.patch(
  "/admin/:id/status",
  validateRequest(reservationStatusInput),
  asyncHandler(async (req, res) =>
    sendSuccess(
      res,
      await ReservationsService.setStatus(
        pathId(req.params.id),
        req.body.status,
      ),
    ),
  ),
);
router.get(
  "/admin/table/:id",
  asyncHandler(async (req, res) =>
    sendSuccess(
      res,
      await ReservationsService.tableSummary(pathId(req.params.id)),
    ),
  ),
);
export default router;
