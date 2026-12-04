import assert from "node:assert/strict";
import test from "node:test";
import { arDateKey } from "../../utils/argentinaTime";
import {
  localInstant,
  localTime,
  slotsBetween,
  reservationStartTimes,
} from "./reservations.time";
import {
  reservationInput,
  reservationConfigInput,
} from "./reservations.schema";

test("fecha argentina conserva día y hora al pasar a UTC", () => {
  const value = localInstant("2026-12-15", "20:30");
  assert.equal(value.toISOString(), "2026-12-15T23:30:00.000Z");
  assert.equal(arDateKey(value), "2026-12-15");
  assert.equal(localTime(value), "20:30");
  assert.throws(() => localInstant("2026-02-31", "20:30"));
});

test("los intervalos contiguos no comparten posiciones y los superpuestos sí", () => {
  const first = slotsBetween(
    localInstant("2026-12-15", "20:00"),
    localInstant("2026-12-15", "21:30"),
  );
  const overlap = slotsBetween(
    localInstant("2026-12-15", "20:30"),
    localInstant("2026-12-15", "22:00"),
  );
  const next = slotsBetween(
    localInstant("2026-12-15", "21:30"),
    localInstant("2026-12-15", "23:00"),
  );
  assert.equal(first.length, 18);
  assert.equal(
    first[0].toISOString(),
    localInstant("2026-12-15", "20:00").toISOString(),
  );
  assert.equal(
    first[first.length - 1]?.toISOString(),
    localInstant("2026-12-15", "21:25").toISOString(),
  );
  assert(
    first.some((slot) =>
      overlap.some((other) => slot.getTime() === other.getTime()),
    ),
  );
  assert(
    !first.some((slot) =>
      next.some((other) => slot.getTime() === other.getTime()),
    ),
  );
});

test("valida contacto, rango y duración de reservas", () => {
  const valid = {
    date: "2026-12-15",
    time: "20:00",
    people: 2,
    zoneId: "507f1f77bcf86cd799439011",
    customer: { name: "Ana Gómez", phone: "3794000000" },
  };
  assert(reservationInput.safeParse(valid).success);
  assert(!reservationInput.safeParse({ ...valid, zoneId: undefined }).success);
  assert(
    !reservationInput.safeParse({
      ...valid,
      customer: { name: "A", phone: "1" },
    }).success,
  );
  assert(!reservationInput.safeParse({ ...valid, time: "25:00" }).success);
  const config = {
    enabled: true,
    autoConfirm: false,
    durationMinutes: 90,
    intervalMinutes: 30,
    minNoticeHours: 1,
    maxAdvanceDays: 30,
    maxPeople: 12,
    arrivalToleranceMinutes: 15,
    pendingMinutes: 30,
    days: [0, 1, 2, 3, 4, 5, 6],
    ranges: [],
    blockedDates: [],
    specialDates: [],
    enabledZoneIds: [],
    enabledTableIds: [],
  };
  assert(reservationConfigInput.safeParse(config).success);
  assert(
    !reservationConfigInput.safeParse({ ...config, durationMinutes: 92 })
      .success,
  );
  assert(
    !reservationConfigInput.safeParse({
      ...config,
      ranges: [{ open: "21:00", close: "20:00" }],
    }).success,
  );
});

test("respeta cierres entre turnos, anticipación y fechas especiales", () => {
  const cfg = {
    enabled: true,
    maxPeople: 8,
    days: [2],
    blockedDates: [],
    specialDates: [],
    ranges: [],
    minNoticeHours: 1,
    maxAdvanceDays: 30,
    durationMinutes: 90,
    intervalMinutes: 30,
  };
  const store = {
    dailySchedule: [
      {
        day: "Martes",
        isStoreOpen: true,
        ranges: [
          { open: "20:00", close: "20:30" },
          { open: "21:00", close: "23:00" },
        ],
      },
    ],
  };
  const now = localInstant("2026-12-15", "19:00").getTime();
  assert.deepEqual(reservationStartTimes("2026-12-15", 2, cfg, store, now), [
    "21:00",
    "21:30",
  ]);
  assert.deepEqual(
    reservationStartTimes(
      "2026-12-15",
      2,
      cfg,
      store,
      localInstant("2026-12-15", "20:30").getTime(),
    ),
    ["21:30"],
  );
  assert.deepEqual(reservationStartTimes("2026-12-15", 9, cfg, store, now), []);
  assert.deepEqual(
    reservationStartTimes(
      "2026-12-15",
      2,
      { ...cfg, blockedDates: ["2026-12-15"] },
      store,
      now,
    ),
    [],
  );
  assert.deepEqual(
    reservationStartTimes(
      "2026-12-15",
      2,
      {
        ...cfg,
        specialDates: [{ date: "2026-12-15", closed: true, ranges: [] }],
      },
      store,
      now,
    ),
    [],
  );
  assert.deepEqual(
    reservationStartTimes(
      "2026-12-15",
      2,
      {
        ...cfg,
        specialDates: [
          {
            date: "2026-12-15",
            closed: false,
            ranges: [{ open: "21:30", close: "23:00" }],
          },
        ],
      },
      store,
      now,
    ),
    ["21:30"],
  );
});
