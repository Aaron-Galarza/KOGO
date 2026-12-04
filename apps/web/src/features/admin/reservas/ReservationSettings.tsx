"use client";

import { useEffect, useState } from "react";
import {
  reservationsService,
  type ReservationConfig,
} from "@/services/reservations.service";
import {
  tablesService,
  type Furniture,
  type TableZone,
} from "@/services/tables.service";
import { getApiError } from "@/utils/apiError";

const dayNames = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];
const field =
  "mt-1 w-full rounded-lg border border-[#dfd5ca] bg-white p-2 outline-none focus:border-[#D95A2B]";
const numberFields: {
  key: keyof ReservationConfig;
  label: string;
  min: number;
  max: number;
  step?: number;
}[] = [
  {
    key: "durationMinutes",
    label: "Duración (min)",
    min: 30,
    max: 360,
    step: 5,
  },
  {
    key: "intervalMinutes",
    label: "Intervalo entre horarios (min)",
    min: 5,
    max: 120,
    step: 5,
  },
  {
    key: "minNoticeHours",
    label: "Anticipación mínima (horas)",
    min: 0,
    max: 72,
  },
  {
    key: "maxAdvanceDays",
    label: "Anticipación máxima (días)",
    min: 1,
    max: 365,
  },
  { key: "maxPeople", label: "Personas máximas", min: 1, max: 100 },
  {
    key: "arrivalToleranceMinutes",
    label: "Tolerancia de llegada (min)",
    min: 0,
    max: 120,
  },
  {
    key: "pendingMinutes",
    label: "Espera de solicitud pendiente (min)",
    min: 5,
    max: 1440,
  },
];

export function ReservationSettings() {
  const [config, setConfig] = useState<ReservationConfig | null>(null);
  const [zones, setZones] = useState<TableZone[]>([]);
  const [tables, setTables] = useState<Furniture[]>([]);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [blockedInput, setBlockedInput] = useState("");
  useEffect(() => {
    Promise.all([reservationsService.config(), tablesService.zones()])
      .then(async ([cfg, areas]) => {
        setConfig({ ...cfg, specialDates: cfg.specialDates || [] });
        setBlockedInput(cfg.blockedDates.join(", "));
        setZones(areas);
        setTables(
          (
            await Promise.all(
              areas.map((area) => tablesService.furniture(area._id)),
            )
          ).flat(),
        );
      })
      .catch((error) =>
        setMessage(getApiError(error, "No pudimos cargar la configuración")),
      );
  }, []);
  if (!config)
    return (
      <p className="p-5 text-sm">{message || "Cargando configuración…"}</p>
    );
  const set = <K extends keyof ReservationConfig>(
    key: K,
    value: ReservationConfig[K],
  ) => setConfig({ ...config, [key]: value });
  const updateSpecial = (
    index: number,
    change: Partial<ReservationConfig["specialDates"][number]>,
  ) =>
    set(
      "specialDates",
      config.specialDates.map((item, i) =>
        i === index ? { ...item, ...change } : item,
      ),
    );
  const save = async () => {
    setBusy(true);
    setMessage("");
    try {
      const body = {
        ...config,
        blockedDates: blockedInput
          .split(",")
          .map((value) => value.trim())
          .filter(Boolean),
      };
      const saved = await reservationsService.saveConfig(body);
      setConfig(saved);
      setMessage("Configuración guardada.");
    } catch (error) {
      setMessage(getApiError(error, "No pudimos guardar la configuración"));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="space-y-5 rounded-2xl border border-[#ebdfd2] bg-white p-5 shadow-sm">
      <div>
        <h2 className="text-lg font-extrabold">Configuración de reservas</h2>
        <p className="text-sm text-[#746d65]">
          Los horarios generales del local son el límite. Los rangos de abajo
          pueden restringirlos.
        </p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="flex items-center gap-3 rounded-xl bg-orange-50 p-3 text-sm font-semibold">
          <input
            type="checkbox"
            checked={config.enabled}
            onChange={(e) => set("enabled", e.target.checked)}
          />{" "}
          Reservas online activas
        </label>
        <label className="flex items-center gap-3 rounded-xl bg-orange-50 p-3 text-sm font-semibold">
          <input
            type="checkbox"
            checked={config.autoConfirm}
            onChange={(e) => set("autoConfirm", e.target.checked)}
          />{" "}
          Confirmación automática
        </label>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {numberFields.map(({ key, label, min, max, step }) => (
          <label key={key} className="text-sm font-semibold">
            {label}
            <input
              type="number"
              min={min}
              max={max}
              step={step || 1}
              value={config[key] as number}
              onChange={(e) => set(key, Number(e.target.value))}
              className={field}
            />
          </label>
        ))}
      </div>
      <fieldset>
        <legend className="mb-2 text-sm font-bold">Días habilitados</legend>
        <div className="flex flex-wrap gap-2">
          {dayNames.map((name, index) => (
            <label
              key={name}
              className="flex min-h-11 items-center gap-2 rounded-lg border px-3 text-sm"
            >
              <input
                type="checkbox"
                checked={config.days.includes(index)}
                onChange={(e) =>
                  set(
                    "days",
                    e.target.checked
                      ? [...config.days, index].sort()
                      : config.days.filter((day) => day !== index),
                  )
                }
              />
              {name}
            </label>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend className="mb-2 text-sm font-bold">Turnos de reserva</legend>
        <p className="mb-2 text-xs text-[#746d65]">
          Si no agregás turnos, se usan los horarios generales del local.
        </p>
        {config.ranges.map((range, index) => (
          <div key={index} className="mb-2 flex flex-wrap items-center gap-2">
            <input
              aria-label="Apertura"
              type="time"
              value={range.open}
              onChange={(e) =>
                set(
                  "ranges",
                  config.ranges.map((item, i) =>
                    i === index ? { ...item, open: e.target.value } : item,
                  ),
                )
              }
              className="rounded-lg border p-2"
            />
            <span>a</span>
            <input
              aria-label="Cierre"
              type="time"
              value={range.close}
              onChange={(e) =>
                set(
                  "ranges",
                  config.ranges.map((item, i) =>
                    i === index ? { ...item, close: e.target.value } : item,
                  ),
                )
              }
              className="rounded-lg border p-2"
            />
            <button
              onClick={() =>
                set(
                  "ranges",
                  config.ranges.filter((_, i) => i !== index),
                )
              }
              className="rounded-lg border border-red-200 px-3 py-2 text-sm text-red-700"
            >
              Quitar
            </button>
          </div>
        ))}
        <button
          onClick={() =>
            set("ranges", [...config.ranges, { open: "12:00", close: "15:00" }])
          }
          className="rounded-lg border px-3 py-2 text-sm font-semibold"
        >
          Agregar turno
        </button>
      </fieldset>
      <label className="block text-sm font-semibold">
        Fechas bloqueadas (AAAA-MM-DD, separadas por coma)
        <input
          value={blockedInput}
          onChange={(e) => setBlockedInput(e.target.value)}
          className={field}
          placeholder="2026-12-24, 2026-12-31"
        />
      </label>
      <fieldset>
        <legend className="mb-2 text-sm font-bold">
          Fechas especiales y excepciones
        </legend>
        <p className="mb-3 text-xs text-[#746d65]">
          Una fecha especial puede habilitar un día normalmente excluido o
          restringir su horario. Nunca se extiende más allá del horario general
          del local.
        </p>
        <div className="space-y-3">
          {config.specialDates.map((special, index) => (
            <div key={index} className="rounded-xl border border-[#ebdfd2] p-3">
              <div className="flex flex-wrap items-end gap-3">
                <label className="text-sm font-semibold">
                  Fecha
                  <input
                    type="date"
                    value={special.date}
                    onChange={(e) =>
                      updateSpecial(index, { date: e.target.value })
                    }
                    className={field}
                  />
                </label>
                <label className="flex min-h-11 items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={special.closed}
                    onChange={(e) =>
                      updateSpecial(index, { closed: e.target.checked })
                    }
                  />{" "}
                  Cerrado para reservas
                </label>
                <button
                  type="button"
                  onClick={() =>
                    set(
                      "specialDates",
                      config.specialDates.filter((_, i) => i !== index),
                    )
                  }
                  className="min-h-10 rounded-lg border border-red-200 px-3 text-sm text-red-700"
                >
                  Quitar fecha
                </button>
              </div>
              {!special.closed && (
                <div className="mt-3">
                  <p className="mb-2 text-xs text-[#746d65]">
                    Sin turnos propios: usa los turnos habituales.
                  </p>
                  {special.ranges.map((range, rangeIndex) => (
                    <div
                      key={rangeIndex}
                      className="mb-2 flex flex-wrap items-center gap-2"
                    >
                      <input
                        type="time"
                        aria-label="Apertura especial"
                        value={range.open}
                        onChange={(e) =>
                          updateSpecial(index, {
                            ranges: special.ranges.map((item, i) =>
                              i === rangeIndex
                                ? { ...item, open: e.target.value }
                                : item,
                            ),
                          })
                        }
                        className="rounded-lg border p-2"
                      />
                      <span>a</span>
                      <input
                        type="time"
                        aria-label="Cierre especial"
                        value={range.close}
                        onChange={(e) =>
                          updateSpecial(index, {
                            ranges: special.ranges.map((item, i) =>
                              i === rangeIndex
                                ? { ...item, close: e.target.value }
                                : item,
                            ),
                          })
                        }
                        className="rounded-lg border p-2"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          updateSpecial(index, {
                            ranges: special.ranges.filter(
                              (_, i) => i !== rangeIndex,
                            ),
                          })
                        }
                        className="rounded-lg border px-3 py-2 text-xs"
                      >
                        Quitar turno
                      </button>
                    </div>
                  ))}
                  <button
                    type="button"
                    onClick={() =>
                      updateSpecial(index, {
                        ranges: [
                          ...special.ranges,
                          { open: "12:00", close: "15:00" },
                        ],
                      })
                    }
                    className="rounded-lg border px-3 py-2 text-xs font-semibold"
                  >
                    Agregar turno especial
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
        <button
          type="button"
          onClick={() =>
            set("specialDates", [
              ...config.specialDates,
              {
                date: new Date(Date.now() - 10_800_000)
                  .toISOString()
                  .slice(0, 10),
                closed: false,
                ranges: [],
              },
            ])
          }
          className="mt-3 rounded-lg border px-3 py-2 text-sm font-semibold"
        >
          Agregar fecha especial
        </button>
      </fieldset>
      <fieldset>
        <legend className="mb-2 text-sm font-bold">Zonas habilitadas</legend>
        <p className="mb-2 text-xs text-[#746d65]">
          Sin selección: todas las zonas.
        </p>
        <div className="flex flex-wrap gap-2">
          {zones.map((zone) => (
            <label
              key={zone._id}
              className="flex items-center gap-2 rounded-lg border px-3 py-2 text-sm"
            >
              <input
                type="checkbox"
                checked={config.enabledZoneIds.includes(zone._id)}
                onChange={(e) =>
                  set(
                    "enabledZoneIds",
                    e.target.checked
                      ? [...config.enabledZoneIds, zone._id]
                      : config.enabledZoneIds.filter((id) => id !== zone._id),
                  )
                }
              />
              {zone.name}
            </label>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend className="mb-2 text-sm font-bold">
          Mesas y barras habilitadas
        </legend>
        <p className="mb-2 text-xs text-[#746d65]">
          Sin selección: todas las mesas de las zonas habilitadas.
        </p>
        <div className="grid max-h-56 gap-2 overflow-y-auto sm:grid-cols-2 lg:grid-cols-3">
          {tables.map((table) => (
            <label
              key={table._id}
              className="flex items-center gap-2 rounded-lg border px-3 py-2 text-sm"
            >
              <input
                type="checkbox"
                checked={config.enabledTableIds.includes(table._id)}
                onChange={(e) =>
                  set(
                    "enabledTableIds",
                    e.target.checked
                      ? [...config.enabledTableIds, table._id]
                      : config.enabledTableIds.filter((id) => id !== table._id),
                  )
                }
              />
              {table.name}
            </label>
          ))}
        </div>
      </fieldset>
      {message && (
        <p role="status" className="text-sm">
          {message}
        </p>
      )}
      <button
        disabled={busy}
        onClick={save}
        className="min-h-11 rounded-xl bg-[#D95A2B] px-6 font-bold text-white disabled:opacity-50"
      >
        {busy ? "Guardando…" : "Guardar configuración"}
      </button>
    </div>
  );
}
