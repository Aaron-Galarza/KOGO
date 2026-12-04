import assert from "node:assert/strict";
import test from "node:test";
import mongoose from "mongoose";
import { arDateKey } from "../../utils/argentinaTime";
import { Furniture, TableZone } from "../tables/tables.model";
import { TablesService } from "../tables/tables.service";
import { Reservation, ReservationSlot } from "./reservations.model";
import { ReservationsService } from "./reservations.service";
import { localInstant, slotsBetween } from "./reservations.time";

test(
  "reserva simultánea, cancelación y reasignación usan el mismo bloqueo",
  { skip: !process.env.TEST_MONGO_URI, timeout: 60_000 },
  async (t) => {
    await mongoose.connect(process.env.TEST_MONGO_URI!);
    let zoneId: mongoose.Types.ObjectId | undefined;
    const tableIds: mongoose.Types.ObjectId[] = [];
    try {
      await ReservationSlot.init();
      const zone = await TableZone.create({
        name: `Prueba temporal ${new mongoose.Types.ObjectId()}`,
        order: 999,
      });
      zoneId = zone._id;
      for (const code of ["PRUEBA-A", "PRUEBA-B", "PRUEBA-C"]) {
        const table = await Furniture.create({
          zoneId,
          kind: "table",
          code,
          name: code,
          capacity: 4,
          shape: "square",
          unavailable: false,
          x: 100,
          y: 100,
          width: 100,
          height: 100,
          rotation: 0,
        });
        tableIds.push(table._id);
      }
      let choice: { date: string; time: string } | undefined;
      for (let days = 2; days <= 25 && !choice; days++) {
        const date = arDateKey(new Date(Date.now() + days * 86_400_000));
        const availability = await ReservationsService.availability(
          date,
          2,
          undefined,
          true,
        );
        if (availability.times.length)
          choice = { date, time: availability.times[0] };
      }
      if (!choice) {
        t.skip("El local no tiene turnos de reserva habilitados en el período");
        return;
      }
      const body = {
        ...choice,
        people: 2,
        tableId: String(tableIds[0]),
        customer: { name: "Prueba automática", phone: "3794000000" },
      };
      const race = await Promise.allSettled([
        ReservationsService.create(body, true),
        ReservationsService.create(body, true),
      ]);
      assert.equal(
        race.filter((result) => result.status === "fulfilled").length,
        1,
      );
      assert.equal(
        race.filter((result) => result.status === "rejected").length,
        1,
      );
      const first = await Reservation.findOne({
        tableId: tableIds[0],
      }).orFail();
      await assert.rejects(() =>
        TablesService.updateFurniture(String(tableIds[0]), {
          unavailable: true,
        }),
      );
      await assert.rejects(() =>
        TablesService.removeFurniture(String(tableIds[0])),
      );
      await assert.rejects(() =>
        ReservationsService.setStatus(String(first._id), "present"),
      );
      const second = await ReservationsService.create(
        { ...body, tableId: String(tableIds[1]) },
        true,
      );
      const secondDoc = await Reservation.findOne({
        code: second.code,
      }).orFail();
      await assert.rejects(() =>
        ReservationsService.edit(String(secondDoc._id), {
          tableId: String(tableIds[0]),
        }),
      );
      await ReservationsService.setStatus(String(first._id), "cancelled");
      const moved = await ReservationsService.edit(String(secondDoc._id), {
        tableId: String(tableIds[0]),
      });
      assert.equal(String(moved?.tableId), String(tableIds[0]));
      const replacement = await ReservationsService.create(
        { ...body, tableId: String(tableIds[1]) },
        true,
      );
      assert(replacement.code);
      const cfg = await ReservationsService.configuration();
      const start = localInstant(choice.date, choice.time);
      const end = new Date(start.getTime() + cfg.durationMinutes * 60_000);
      const pendingId = new mongoose.Types.ObjectId();
      await Reservation.create({
        _id: pendingId,
        code: `KO-TEST-${pendingId.toString().slice(-8)}`,
        source: "public",
        status: "pending",
        tableId: tableIds[2],
        tableSnapshot: {
          zoneName: zone.name,
          furnitureName: "PRUEBA-C",
          furnitureCode: "PRUEBA-C",
        },
        start,
        end,
        people: 2,
        customer: body.customer,
        pendingUntil: new Date(Date.now() - 1000),
      });
      await ReservationSlot.insertMany(
        slotsBetween(start, end).map((at) => ({
          tableId: tableIds[2],
          at,
          reservationId: pendingId,
        })),
      );
      await ReservationsService.expirePending();
      assert.equal((await Reservation.findById(pendingId))?.status, "expired");
      assert.equal(
        await ReservationSlot.countDocuments({ reservationId: pendingId }),
        0,
      );
      const presentId = new mongoose.Types.ObjectId();
      await Reservation.create({
        _id: presentId,
        code: `KO-TEST-${presentId.toString().slice(-8)}`,
        source: "admin",
        status: "present",
        tableId: tableIds[2],
        tableSnapshot: {
          zoneName: zone.name,
          furnitureName: "PRUEBA-C",
          furnitureCode: "PRUEBA-C",
        },
        start: new Date(Date.now() - 3_600_000),
        end: new Date(Date.now() - 1_800_000),
        people: 2,
        customer: body.customer,
      });
      const tableState = await TablesService.furniture(String(zoneId));
      assert.equal(
        tableState.find((item) => String(item._id) === String(tableIds[2]))
          ?.status,
        "occupied",
      );
    } finally {
      if (tableIds.length) {
        await ReservationSlot.deleteMany({ tableId: { $in: tableIds } });
        await Reservation.deleteMany({ tableId: { $in: tableIds } });
        await Furniture.deleteMany({ _id: { $in: tableIds } });
      }
      if (zoneId) await TableZone.deleteOne({ _id: zoneId });
      await mongoose.disconnect();
    }
  },
);
