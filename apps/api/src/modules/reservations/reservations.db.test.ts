import assert from "node:assert/strict";
import test from "node:test";
import mongoose from "mongoose";
import { ReservationSlot } from "./reservations.model";
import { localInstant, slotsBetween } from "./reservations.time";

test(
  "índice único impide dos reservas simultáneas y permite reutilizar tras liberar",
  { skip: !process.env.TEST_MONGO_URI },
  async () => {
    const tableId = new mongoose.Types.ObjectId();
    const firstId = new mongoose.Types.ObjectId();
    const secondId = new mongoose.Types.ObjectId();
    const start = localInstant("2026-12-15", "20:00");
    const end = localInstant("2026-12-15", "21:30");
    const slots = slotsBetween(start, end);
    await mongoose.connect(process.env.TEST_MONGO_URI!);
    try {
      await ReservationSlot.init();
      const reserve = (reservationId: mongoose.Types.ObjectId) =>
        mongoose.connection.transaction(async (session) => {
          await ReservationSlot.insertMany(
            slots.map((at) => ({ tableId, at, reservationId })),
            { session },
          );
        });
      const results = await Promise.allSettled([
        reserve(firstId),
        reserve(secondId),
      ]);
      assert.equal(
        results.filter((result) => result.status === "fulfilled").length,
        1,
      );
      assert.equal(
        results.filter((result) => result.status === "rejected").length,
        1,
      );
      assert.equal(
        await ReservationSlot.countDocuments({ tableId }),
        slots.length,
      );
      await ReservationSlot.deleteMany({ tableId });
      await reserve(secondId);
      assert.equal(
        await ReservationSlot.countDocuments({ tableId }),
        slots.length,
      );
    } finally {
      await ReservationSlot.deleteMany({ tableId });
      await mongoose.disconnect();
    }
  },
);
