import { AR_OFFSET_MS, arDateKey } from "../../utils/argentinaTime";
import type { IConfig } from "../config/config.model";
import type { IReservationConfig } from "./reservations.config";

type HoursConfig = Pick<
  IReservationConfig,
  | "enabled"
  | "maxPeople"
  | "days"
  | "blockedDates"
  | "specialDates"
  | "ranges"
  | "minNoticeHours"
  | "maxAdvanceDays"
  | "durationMinutes"
  | "intervalMinutes"
>;
type StoreHours = Pick<IConfig, "dailySchedule">;
const dayNames = [
  "Domingo",
  "Lunes",
  "Martes",
  "Miércoles",
  "Jueves",
  "Viernes",
  "Sábado",
];
const minutes = (value: string) =>
  Number(value.slice(0, 2)) * 60 + Number(value.slice(3));

export function localInstant(day: string, time: string): Date {
  const [year, month, date] = day.split("-").map(Number);
  const [hour, minute] = time.split(":").map(Number);
  const result = new Date(
    Date.UTC(year, month - 1, date, hour, minute) + AR_OFFSET_MS,
  );
  if (arDateKey(result) !== day) throw new Error("Fecha inválida");
  return result;
}

export function slotsBetween(start: Date, end: Date): Date[] {
  const length = (end.getTime() - start.getTime()) / 300_000;
  if (!Number.isInteger(length) || length < 1 || length > 72)
    throw new Error("Intervalo de reserva inválido");
  return Array.from(
    { length },
    (_, index) => new Date(start.getTime() + index * 300_000),
  );
}

export function localTime(date: Date): string {
  return new Date(date.getTime() - AR_OFFSET_MS).toISOString().slice(11, 16);
}

export function reservationStartTimes(
  date: string,
  people: number,
  cfg: HoursConfig,
  store: StoreHours,
  nowMs: number,
  admin = false,
): string[] {
  if ((!admin && !cfg.enabled) || people > cfg.maxPeople) return [];
  const day = localInstant(date, "12:00");
  const special = cfg.specialDates.find((item) => item.date === date);
  if (
    cfg.blockedDates.includes(date) ||
    special?.closed ||
    (!cfg.days.includes(day.getUTCDay()) && !special)
  )
    return [];
  const schedule = store.dailySchedule.find(
    (entry) => entry.day === dayNames[day.getUTCDay()],
  );
  if (!schedule?.isStoreOpen) return [];
  const ranges = special?.ranges.length
    ? special.ranges
    : cfg.ranges.length
      ? cfg.ranges
      : schedule.ranges;
  const minStart = nowMs + cfg.minNoticeHours * 3_600_000;
  const maxStart = nowMs + cfg.maxAdvanceDays * 86_400_000;
  const starts: string[] = [];
  for (const range of ranges) {
    for (
      let at = minutes(range.open);
      at + cfg.durationMinutes <= minutes(range.close);
      at += cfg.intervalMinutes
    ) {
      const time = `${String(Math.floor(at / 60)).padStart(2, "0")}:${String(at % 60).padStart(2, "0")}`;
      const instant = localInstant(date, time).getTime();
      if (
        at % 5 === 0 &&
        instant >= minStart &&
        instant <= maxStart &&
        schedule.ranges.some(
          (general) =>
            minutes(general.open) <= at &&
            at + cfg.durationMinutes <= minutes(general.close),
        )
      )
        starts.push(time);
    }
  }
  return [...new Set(starts)];
}
