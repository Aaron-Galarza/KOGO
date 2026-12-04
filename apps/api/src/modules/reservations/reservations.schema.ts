import { z } from "zod";
import { RESERVATION_STATUSES } from "./reservations.model";
import { localInstant } from "./reservations.time";

const date = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((value) => {
    try {
      localInstant(value, "12:00");
      return true;
    } catch {
      return false;
    }
  }, "Fecha inválida");
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const id = z.string().regex(/^[0-9a-fA-F]{24}$/);
const range = z
  .object({ open: time, close: time })
  .refine(({ open, close }) => open < close);

export const reservationConfigInput = z
  .object({
    enabled: z.boolean(),
    autoConfirm: z.boolean(),
    durationMinutes: z.number().int().min(30).max(360).multipleOf(5),
    intervalMinutes: z.number().int().min(5).max(120).multipleOf(5),
    minNoticeHours: z.number().min(0).max(72),
    maxAdvanceDays: z.number().int().min(1).max(365),
    maxPeople: z.number().int().min(1).max(100),
    arrivalToleranceMinutes: z.number().int().min(0).max(120),
    pendingMinutes: z.number().int().min(5).max(1440),
    days: z.array(z.number().int().min(0).max(6)).max(7),
    ranges: z.array(range).max(8),
    blockedDates: z.array(date).max(100),
    specialDates: z
      .array(
        z.object({ date, closed: z.boolean(), ranges: z.array(range).max(8) }),
      )
      .max(100),
    enabledZoneIds: z.array(id).max(100),
    enabledTableIds: z.array(id).max(500),
  })
  .refine(
    (value) =>
      new Set(value.specialDates.map((item) => item.date)).size ===
      value.specialDates.length,
    { message: "Las fechas especiales no deben repetirse" },
  );

const reservationBase = z.object({
  date,
  time,
  people: z.number().int().min(1).max(100),
  tableId: id.optional(),
  zoneId: id.optional(),
  customer: z.object({
    name: z.string().trim().min(2).max(100),
    phone: z.string().trim().min(7).max(30),
    email: z.email().max(160).optional().or(z.literal("")),
    notes: z.string().trim().max(500).optional(),
  }),
});
export const reservationInput = reservationBase.refine(
  (value) => value.tableId || value.zoneId,
  { message: "Seleccioná una zona o mesa" },
);

export const reservationEditInput = reservationBase
  .pick({ date: true, time: true, people: true, tableId: true, zoneId: true })
  .partial();
export const reservationStatusInput = z.object({
  status: z.enum(RESERVATION_STATUSES),
});
export const availabilityInput = z.object({
  date,
  people: z.coerce.number().int().min(1).max(100),
  time: time.optional(),
});
export const calendarInput = z.object({
  month: z
    .string()
    .regex(/^\d{4}-(0[1-9]|1[0-2])$/)
    .refine(
      (value) =>
        Number(value.slice(0, 4)) >= 2020 && Number(value.slice(0, 4)) <= 2100,
    ),
  people: z.coerce.number().int().min(1).max(100),
});
export const adminListInput = z.object({
  date: date.optional(),
  status: z.enum(RESERVATION_STATUSES).optional(),
  zoneId: id.optional(),
  tableId: id.optional(),
  search: z.string().trim().max(100).optional(),
});
