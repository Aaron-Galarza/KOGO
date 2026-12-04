import { createHash } from "node:crypto";
import { Router } from "express";
import mongoose from "mongoose";
import { z } from "zod";
import { Review, REVIEW_STATUSES } from "./reviews.model";
import { protect, isAdmin } from "../../middlewares/auth.middleware";
import { validateRequest } from "../../middlewares/validate.middleware";
import { asyncHandler } from "../../utils/asyncHandler";
import { sendSuccess } from "../../utils/response";
import { AppError } from "../../utils/appError";
import { reviewLimiter } from "../../middlewares/rateLimit.middleware";
import { arDateKey } from "../../utils/argentinaTime";

const router = Router();
const pathId = (value: unknown) => {
  const id = String(value);
  if (!mongoose.isValidObjectId(id)) throw new AppError("Id inválido", 400);
  return id;
};
const input = z.object({
  name: z.string().trim().min(2).max(80),
  rating: z.number().int().min(1).max(5),
  comment: z.string().trim().min(10).max(1000),
});
const moderation = z.object({
  status: z.enum(REVIEW_STATUSES).exclude(["pending"]),
});
const response = z.object({ response: z.string().trim().max(1000) });

router.get(
  "/",
  asyncHandler(async (_req, res) => {
    const [items, stats] = await Promise.all([
      Review.find({ status: "published" })
        .select("name rating comment response createdAt")
        .sort({ createdAt: -1 })
        .limit(30)
        .lean(),
      Review.aggregate([
        { $match: { status: "published" } },
        {
          $group: {
            _id: null,
            count: { $sum: 1 },
            average: { $avg: "$rating" },
          },
        },
      ]),
    ]);
    sendSuccess(res, {
      items,
      count: stats[0]?.count ?? 0,
      average: stats[0]?.average ?? 0,
    });
  }),
);
router.post(
  "/",
  reviewLimiter,
  validateRequest(input),
  asyncHandler(async (req, res) => {
    const ipHash = createHash("sha256")
      .update(`${process.env.JWT_SECRET}:${req.ip || "unknown"}`)
      .digest("hex");
    try {
      await Review.create({
        ...req.body,
        ipHash,
        ipDay: arDateKey(new Date()),
        status: "pending",
      });
    } catch (error) {
      if ((error as { code?: number }).code === 11000)
        throw new AppError(
          "Ya recibimos una reseña tuya hoy. Intentá mañana.",
          429,
        );
      throw error;
    }
    sendSuccess(
      res,
      { message: "Tu reseña quedó pendiente de moderación" },
      201,
    );
  }),
);

router.use("/admin", protect, isAdmin);
router.get(
  "/admin",
  asyncHandler(async (req, res) => {
    const status =
      typeof req.query.status === "string" &&
      REVIEW_STATUSES.includes(
        req.query.status as (typeof REVIEW_STATUSES)[number],
      )
        ? req.query.status
        : undefined;
    const rating = Number(req.query.rating);
    const date =
      typeof req.query.date === "string" &&
      /^\d{4}-\d{2}-\d{2}$/.test(req.query.date)
        ? req.query.date
        : undefined;
    const query: Record<string, unknown> = {
      ...(status ? { status } : {}),
      ...(rating >= 1 && rating <= 5 ? { rating } : {}),
    };
    if (date)
      query.createdAt = {
        $gte: new Date(`${date}T03:00:00.000Z`),
        $lt: new Date(new Date(`${date}T03:00:00.000Z`).getTime() + 86_400_000),
      };
    sendSuccess(
      res,
      await Review.find(query)
        .select("-ipHash")
        .sort({ createdAt: -1 })
        .limit(300)
        .lean(),
    );
  }),
);
router.patch(
  "/admin/:id/status",
  validateRequest(moderation),
  asyncHandler(async (req, res) => {
    const item = await Review.findByIdAndUpdate(
      pathId(req.params.id),
      { status: req.body.status },
      { new: true, runValidators: true },
    ).select("-ipHash");
    if (!item) throw new AppError("Reseña no encontrada", 404);
    sendSuccess(res, item);
  }),
);
router.put(
  "/admin/:id/response",
  validateRequest(response),
  asyncHandler(async (req, res) => {
    const item = await Review.findByIdAndUpdate(
      pathId(req.params.id),
      { response: req.body.response },
      { new: true, runValidators: true },
    ).select("-ipHash");
    if (!item) throw new AppError("Reseña no encontrada", 404);
    sendSuccess(res, item);
  }),
);
router.delete(
  "/admin/:id",
  asyncHandler(async (req, res) => {
    const item = await Review.findByIdAndDelete(pathId(req.params.id));
    if (!item) throw new AppError("Reseña no encontrada", 404);
    sendSuccess(res, { id: req.params.id });
  }),
);
export default router;
