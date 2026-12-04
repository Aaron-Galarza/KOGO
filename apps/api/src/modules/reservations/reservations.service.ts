import { randomBytes } from "node:crypto";
import mongoose from "mongoose";
import { AppError } from "../../utils/appError";
import { arDateKey, arDayRange } from "../../utils/argentinaTime";
import { ConfigService } from "../config/config.service";
import { IConfig } from "../config/config.model";
import { Furniture, TableZone } from "../tables/tables.model";
import { ReservationConfig, IReservationConfig } from "./reservations.config";
import {
  Reservation,
  ReservationSlot,
  ReservationStatus,
} from "./reservations.model";
import {
  localInstant,
  localTime,
  slotsBetween,
  reservationStartTimes,
} from "./reservations.time";
import { z } from "zod";
import {
  reservationConfigInput,
  reservationInput,
  reservationEditInput,
  adminListInput,
} from "./reservations.schema";

type Input = z.infer<typeof reservationInput>;
type ListInput = z.infer<typeof adminListInput>;
const holds: ReservationStatus[] = ["pending", "confirmed", "present"];

async function configuration() {
  const existing = await ReservationConfig.findOne();
  if (existing) return existing;
  return ReservationConfig.findOneAndUpdate(
    { _id: new mongoose.Types.ObjectId("000000000000000000000001") },
    { $setOnInsert: {} },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  ).orFail();
}

function dateAndTime(date: string, time: string) {
  try {
    return localInstant(date, time);
  } catch {
    throw new AppError("Fecha u horario inválido", 400);
  }
}

async function allowedStarts(
  date: string,
  people: number,
  admin = false,
  context?: { cfg: IReservationConfig; store: IConfig },
) {
  const cfg = context?.cfg || (await configuration());
  if (!admin && !cfg.enabled) return { cfg, starts: [] as string[] };
  if (people > cfg.maxPeople) return { cfg, starts: [] as string[] };
  const store = context?.store || (await ConfigService.getStatus());
  try {
    return {
      cfg,
      starts: reservationStartTimes(
        date,
        people,
        cfg,
        store,
        Date.now(),
        admin,
      ),
    };
  } catch {
    throw new AppError("Fecha u horario inválido", 400);
  }
}

async function expirePending() {
  let total = 0;
  while (
    await Reservation.exists({
      status: "pending",
      pendingUntil: { $lte: new Date() },
    })
  ) {
    const count = await mongoose.connection.transaction(async (session) => {
      const expired = await Reservation.find({
        status: "pending",
        pendingUntil: { $lte: new Date() },
      })
        .select("_id")
        .limit(200)
        .session(session)
        .lean();
      if (!expired.length) return 0;
      const ids = expired.map((item) => item._id);
      await Reservation.updateMany(
        { _id: { $in: ids }, status: "pending" },
        { $set: { status: "expired" } },
        { session },
      );
      await ReservationSlot.deleteMany({ reservationId: { $in: ids } }).session(
        session,
      );
      return expired.length;
    });
    total += count || 0;
  }
  if (total) globalThis.io?.to("kitchen").emit("reservation-updated");
  return total;
}

async function eligibleTables(
  people: number,
  zoneId?: string,
  tableId?: string,
) {
  const cfg = await configuration();
  const filter: Record<string, unknown> = {
    kind: { $in: ["table", "bar"] },
    unavailable: false,
    capacity: { $gte: people },
  };
  if (zoneId) filter.zoneId = zoneId;
  else if (cfg.enabledZoneIds.length)
    filter.zoneId = { $in: cfg.enabledZoneIds };
  if (tableId) filter._id = tableId;
  else if (cfg.enabledTableIds.length)
    filter._id = { $in: cfg.enabledTableIds };
  const furniture = (
    await Furniture.find(filter).sort({ capacity: 1, name: 1 }).lean()
  ).filter(
    (item) =>
      (!cfg.enabledZoneIds.length ||
        cfg.enabledZoneIds.some((id) => id.equals(item.zoneId))) &&
      (!cfg.enabledTableIds.length ||
        cfg.enabledTableIds.some((id) => id.equals(item._id))),
  );
  const zones = await TableZone.find({
    _id: { $in: furniture.map((item) => item.zoneId) },
  }).lean();
  const names = new Map(zones.map((zone) => [String(zone._id), zone.name]));
  return furniture
    .filter((item) => names.has(String(item.zoneId)))
    .map((item) => ({ ...item, zoneName: names.get(String(item.zoneId))! }));
}

async function freeTables(
  date: string,
  time: string,
  people: number,
  zoneId?: string,
  tableId?: string,
  excludeReservationId?: string,
) {
  const start = dateAndTime(date, time);
  const cfg = await configuration();
  const end = new Date(start.getTime() + cfg.durationMinutes * 60_000);
  const tables = await eligibleTables(people, zoneId, tableId);
  const occupied = await ReservationSlot.find({
    tableId: { $in: tables.map((item) => item._id) },
    at: { $gte: start, $lt: end },
    ...(excludeReservationId
      ? { reservationId: { $ne: excludeReservationId } }
      : {}),
  })
    .select("tableId")
    .lean();
  const ids = new Set(occupied.map((item) => String(item.tableId)));
  const present = await Reservation.find({
    tableId: { $in: tables.map((item) => item._id) },
    status: "present",
    ...(excludeReservationId ? { _id: { $ne: excludeReservationId } } : {}),
  })
    .select("tableId")
    .lean();
  for (const item of present) ids.add(String(item.tableId));
  return tables.filter((item) => !ids.has(String(item._id)));
}

function publicTable(item: Awaited<ReturnType<typeof eligibleTables>>[number]) {
  const {
    _id,
    zoneId,
    zoneName,
    kind,
    name,
    capacity,
    shape,
    x,
    y,
    width,
    height,
    rotation,
  } = item;
  return {
    _id,
    zoneId,
    zoneName,
    kind,
    name,
    capacity,
    shape,
    x,
    y,
    width,
    height,
    rotation,
  };
}

export const ReservationsService = {
  configuration,
  expirePending,
  async calendar(month: string, people: number) {
    await expirePending();
    const cfg = await configuration();
    if (!cfg.enabled || people > cfg.maxPeople)
      return {
        enabled: cfg.enabled,
        dates: [],
        maxPeople: cfg.maxPeople,
        maxAdvanceDays: cfg.maxAdvanceDays,
      };
    const firstMonth = arDateKey(new Date()).slice(0, 7);
    const lastMonth = arDateKey(
      new Date(Date.now() + cfg.maxAdvanceDays * 86_400_000),
    ).slice(0, 7);
    if (month < firstMonth || month > lastMonth)
      return {
        enabled: true,
        dates: [],
        maxPeople: cfg.maxPeople,
        maxAdvanceDays: cfg.maxAdvanceDays,
      };
    const candidates = await eligibleTables(people);
    if (!candidates.length)
      return {
        enabled: true,
        dates: [],
        maxPeople: cfg.maxPeople,
        maxAdvanceDays: cfg.maxAdvanceDays,
      };
    const [year, monthNumber] = month.split("-").map(Number);
    const daysInMonth = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
    const monthStart = localInstant(`${month}-01`, "00:00");
    const monthEnd = new Date(Date.UTC(year, monthNumber, 1) + 3 * 3_600_000);
    const [store, slots, present] = await Promise.all([
      ConfigService.getStatus(),
      ReservationSlot.find({
        tableId: { $in: candidates.map((item) => item._id) },
        at: { $gte: monthStart, $lt: monthEnd },
      })
        .select("tableId at")
        .lean(),
      Reservation.find({
        tableId: { $in: candidates.map((item) => item._id) },
        status: "present",
      })
        .select("tableId")
        .lean(),
    ]);
    const slotKeys = new Set(
      slots.map((slot) => `${slot.tableId}:${slot.at.getTime()}`),
    );
    const presentIds = new Set(present.map((item) => String(item.tableId)));
    const dates: string[] = [];
    for (let day = 1; day <= daysInMonth; day++) {
      const date = `${month}-${String(day).padStart(2, "0")}`;
      const { starts } = await allowedStarts(date, people, false, {
        cfg,
        store,
      });
      if (
        starts.some((time) =>
          candidates.some((table) => {
            const tableId = String(table._id);
            if (presentIds.has(tableId)) return false;
            const start = dateAndTime(date, time).getTime();
            for (
              let at = start;
              at < start + cfg.durationMinutes * 60_000;
              at += 300_000
            )
              if (slotKeys.has(`${tableId}:${at}`)) return false;
            return true;
          }),
        )
      )
        dates.push(date);
    }
    return {
      enabled: true,
      dates,
      maxPeople: cfg.maxPeople,
      maxAdvanceDays: cfg.maxAdvanceDays,
    };
  },
  async updateConfig(body: z.infer<typeof reservationConfigInput>) {
    const current = await configuration();
    return ReservationConfig.findByIdAndUpdate(current._id, body, {
      new: true,
      runValidators: true,
    });
  },
  async availability(
    date: string,
    people: number,
    time?: string,
    admin = false,
  ) {
    await expirePending();
    const { cfg, starts } = await allowedStarts(date, people, admin);
    if (!cfg.enabled && !admin) return { enabled: false, times: [], zones: [] };
    if (!admin && !starts.length)
      return {
        enabled: true,
        times: [],
        zones: [],
        maxPeople: cfg.maxPeople,
        maxAdvanceDays: cfg.maxAdvanceDays,
      };
    const candidates = await eligibleTables(people);
    const { start: dayStart } = arDayRange(date);
    const slots = await ReservationSlot.find({
      tableId: { $in: candidates.map((item) => item._id) },
      at: { $gte: dayStart, $lt: new Date(dayStart.getTime() + 86_400_000) },
    })
      .select("tableId at")
      .lean();
    const present = new Set(
      (
        await Reservation.find({
          tableId: { $in: candidates.map((item) => item._id) },
          status: "present",
        })
          .select("tableId")
          .lean()
      ).map((item) => String(item.tableId)),
    );
    const slotKeys = new Set(
      slots.map((slot) => `${slot.tableId}:${slot.at.getTime()}`),
    );
    const availableAt = (candidateId: string, candidateTime: string) => {
      const start = dateAndTime(date, candidateTime).getTime();
      if (present.has(candidateId)) return false;
      for (
        let at = Math.floor(start / 300_000) * 300_000;
        at < start + cfg.durationMinutes * 60_000;
        at += 300_000
      )
        if (slotKeys.has(`${candidateId}:${at}`)) return false;
      return true;
    };
    const times = starts.filter((candidateTime) =>
      candidates.some((table) => availableAt(String(table._id), candidateTime)),
    );
    const valid = starts.includes(time || "");
    const allFurniture = valid
      ? await Furniture.find({ kind: { $in: ["table", "bar"] } })
          .sort({ name: 1 })
          .lean()
      : [];
    const visible = allFurniture.filter(
      (item) =>
        (!cfg.enabledZoneIds.length ||
          cfg.enabledZoneIds.some((id) => id.equals(item.zoneId))) &&
        (!cfg.enabledTableIds.length ||
          cfg.enabledTableIds.some((id) => id.equals(item._id))),
    );
    const zoneIds = new Set(
      (admin
        ? visible
        : candidates.filter(
            (table) => valid && availableAt(String(table._id), time!),
          )
      ).map((table) => String(table.zoneId)),
    );
    const zones = await TableZone.find({ _id: { $in: [...zoneIds] } })
      .sort({ order: 1, name: 1 })
      .select("name")
      .lean();
    return {
      enabled: true,
      times,
      zones: zones.map((zone) => ({
        _id: zone._id,
        name: zone.name,
        tables: visible
          .filter((item) => String(item.zoneId) === String(zone._id))
          .map((item) => ({
            ...publicTable({ ...item, zoneName: zone.name }),
            available:
              !item.unavailable &&
              item.capacity >= people &&
              availableAt(String(item._id), time!),
          })),
      })),
      maxPeople: cfg.maxPeople,
      maxAdvanceDays: cfg.maxAdvanceDays,
    };
  },
  async create(body: Input, admin = false) {
    await expirePending();
    const { cfg, starts } = await allowedStarts(body.date, body.people, admin);
    if (!admin && !cfg.enabled)
      throw new AppError("Las reservas online están desactivadas", 409);
    if (!starts.includes(body.time))
      throw new AppError("El horario no está disponible", 409);
    const start = dateAndTime(body.date, body.time);
    const end = new Date(start.getTime() + cfg.durationMinutes * 60_000);
    const candidates = await freeTables(
      body.date,
      body.time,
      body.people,
      body.zoneId,
      body.tableId,
    );
    if (!candidates.length)
      throw new AppError("Esa mesa ya no está disponible", 409);
    for (const table of candidates) {
      const reservationId = new mongoose.Types.ObjectId();
      const code = `KO-${randomBytes(6).toString("hex").toUpperCase()}`;
      try {
        await mongoose.connection.transaction(async (session) => {
          const tableLock = await Furniture.updateOne(
            {
              _id: table._id,
              unavailable: false,
              capacity: { $gte: body.people },
            },
            { $currentDate: { updatedAt: true } },
            { session },
          );
          if (!tableLock.matchedCount)
            throw new AppError("La mesa ya no está disponible", 409);
          await Reservation.create(
            [
              {
                _id: reservationId,
                code,
                source: admin ? "admin" : "public",
                status: admin || cfg.autoConfirm ? "confirmed" : "pending",
                tableId: table._id,
                tableSnapshot: {
                  zoneName: table.zoneName,
                  furnitureName: table.name,
                  furnitureCode: table.code,
                },
                start,
                end,
                people: body.people,
                customer: body.customer,
                pendingUntil:
                  admin || cfg.autoConfirm
                    ? undefined
                    : new Date(Date.now() + cfg.pendingMinutes * 60_000),
              },
            ],
            { session },
          );
          await ReservationSlot.insertMany(
            slotsBetween(start, end).map((at) => ({
              tableId: table._id,
              at,
              reservationId,
            })),
            { session },
          );
        });
        globalThis.io?.to("kitchen").emit("reservation-updated");
        return {
          code,
          status: admin || cfg.autoConfirm ? "confirmed" : "pending",
          table: table.name,
          zone: table.zoneName,
          start,
          end,
          ...(admin ? { _id: reservationId } : {}),
        };
      } catch (error) {
        if (
          (error as { code?: number }).code !== 11000 &&
          !(
            error instanceof mongoose.mongo.MongoServerError &&
            error.hasErrorLabel("TransientTransactionError")
          )
        )
          throw error;
        if (body.tableId) break;
      }
    }
    throw new AppError(
      "La mesa acaba de ser reservada. Elegí otro horario o mesa.",
      409,
    );
  },
  async list(filters: ListInput) {
    await expirePending();
    const query: Record<string, unknown> = {};
    if (filters.date) {
      const { start, end } = arDayRange(filters.date);
      query.start = { $gte: start, $lte: end };
    }
    if (filters.status) query.status = filters.status;
    if (filters.tableId) query.tableId = filters.tableId;
    if (filters.zoneId) {
      const tables = await Furniture.find({ zoneId: filters.zoneId })
        .select("_id")
        .lean();
      const ids = tables.map((item) => item._id);
      query.tableId = filters.tableId
        ? ids.some((id) => String(id) === filters.tableId)
          ? filters.tableId
          : { $in: [] }
        : { $in: ids };
    }
    if (filters.search) {
      const safe = filters.search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      query.$or = [
        { code: new RegExp(safe, "i") },
        { "customer.name": new RegExp(safe, "i") },
        { "customer.phone": new RegExp(safe, "i") },
      ];
    }
    if ((await Reservation.countDocuments(query)) > 500)
      throw new AppError(
        "Demasiadas reservas. Acotá la fecha o los filtros.",
        413,
      );
    return Reservation.find(query).sort({ start: 1 }).limit(500).lean();
  },
  async edit(id: string, changes: z.infer<typeof reservationEditInput>) {
    await expirePending();
    const existing = await Reservation.findById(id);
    if (!existing) throw new AppError("Reserva no encontrada", 404);
    if (!["pending", "confirmed"].includes(existing.status))
      throw new AppError(
        "La reserva ya comenzó o terminó; no se puede reasignar",
        409,
      );
    const date = changes.date || arDateKey(existing.start);
    const time = changes.time || localTime(existing.start);
    const people = changes.people || existing.people;
    const { cfg, starts } = await allowedStarts(date, people, true);
    if (!starts.includes(time))
      throw new AppError("El horario no está disponible", 409);
    const tables = await freeTables(
      date,
      time,
      people,
      changes.zoneId,
      changes.tableId || String(existing.tableId),
      id,
    );
    if (!tables.length)
      throw new AppError("La mesa ya no está disponible", 409);
    const table = tables[0];
    const start = dateAndTime(date, time);
    const end = new Date(start.getTime() + cfg.durationMinutes * 60_000);
    try {
      await mongoose.connection.transaction(async (session) => {
        const tableLock = await Furniture.updateOne(
          { _id: table._id, unavailable: false, capacity: { $gte: people } },
          { $currentDate: { updatedAt: true } },
          { session },
        );
        if (!tableLock.matchedCount)
          throw new AppError("La mesa ya no está disponible", 409);
        await ReservationSlot.deleteMany({ reservationId: id }).session(
          session,
        );
        await ReservationSlot.insertMany(
          slotsBetween(start, end).map((at) => ({
            tableId: table._id,
            at,
            reservationId: existing._id,
          })),
          { session },
        );
        await Reservation.updateOne(
          { _id: id },
          {
            $set: {
              start,
              end,
              people,
              tableId: table._id,
              tableSnapshot: {
                zoneName: table.zoneName,
                furnitureName: table.name,
                furnitureCode: table.code,
              },
            },
          },
          { session },
        );
      });
    } catch (error) {
      if ((error as { code?: number }).code === 11000)
        throw new AppError("La mesa acaba de ser reservada", 409);
      throw error;
    }
    globalThis.io?.to("kitchen").emit("reservation-updated");
    return Reservation.findById(id);
  },
  async setStatus(id: string, status: ReservationStatus) {
    await expirePending();
    const existing = await Reservation.findById(id);
    if (!existing) throw new AppError("Reserva no encontrada", 404);
    const transitions: Record<ReservationStatus, ReservationStatus[]> = {
      pending: ["confirmed", "rejected", "cancelled"],
      confirmed: ["present", "cancelled", "no_show"],
      present: ["finished", "cancelled"],
      finished: [],
      cancelled: [],
      rejected: [],
      no_show: [],
      expired: [],
    };
    if (!transitions[existing.status].includes(status))
      throw new AppError("Cambio de estado no permitido", 409);
    const cfg = await configuration();
    if (
      status === "present" &&
      (Date.now() < existing.start.getTime() - 30 * 60_000 ||
        Date.now() > existing.end.getTime())
    )
      throw new AppError(
        "La llegada se puede registrar desde 30 minutos antes del horario y hasta el fin de la reserva",
        409,
      );
    if (
      status === "no_show" &&
      Date.now() <
        existing.start.getTime() + cfg.arrivalToleranceMinutes * 60_000
    )
      throw new AppError("Aún no se cumplió la tolerancia de llegada", 409);
    await mongoose.connection.transaction(async (session) => {
      const result = await Reservation.updateOne(
        { _id: id, status: existing.status },
        { $set: { status, pendingUntil: null } },
        { session },
      );
      if (!result.modifiedCount)
        throw new AppError("La reserva cambió de estado", 409);
      if (!holds.includes(status))
        await ReservationSlot.deleteMany({ reservationId: id }).session(
          session,
        );
    });
    globalThis.io?.to("kitchen").emit("reservation-updated");
    return Reservation.findById(id);
  },
  async tableSummary(tableId: string) {
    await expirePending();
    return Reservation.find({
      tableId,
      $or: [
        { status: "present" },
        { status: { $in: ["pending", "confirmed"] }, end: { $gt: new Date() } },
      ],
    })
      .select("code status start end people customer.name")
      .sort({ start: 1 })
      .limit(30)
      .lean();
  },
};
