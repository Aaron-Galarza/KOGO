import assert from "node:assert/strict";
import test from "node:test";
import mongoose from "mongoose";
import { Review } from "./reviews.model";

test(
  "una persona no puede enviar reseñas repetidas el mismo día",
  { skip: !process.env.TEST_MONGO_URI },
  async () => {
    await mongoose.connect(process.env.TEST_MONGO_URI!);
    const ipHash = `test-${new mongoose.Types.ObjectId()}`;
    try {
      await Review.init();
      const body = {
        name: "Prueba temporal",
        rating: 4,
        comment: "Comentario temporal de prueba",
        status: "pending" as const,
        ipHash,
        ipDay: "2026-12-04",
      };
      await Review.create(body);
      await assert.rejects(
        () => Review.create(body),
        (error: unknown) => (error as { code?: number }).code === 11000,
      );
      assert.equal(await Review.countDocuments({ ipHash }), 1);
    } finally {
      await Review.deleteMany({ ipHash });
      await mongoose.disconnect();
    }
  },
);
