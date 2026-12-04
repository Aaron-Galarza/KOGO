"use client";

import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import {
  reservationsService,
  type ReservationCalendarData,
} from "@/services/reservations.service";

const week = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];
const currentDate = () =>
  new Date(Date.now() - 10_800_000).toISOString().slice(0, 10);
function moveMonth(month: string, step: number) {
  const [year, index] = month.split("-").map(Number);
  const next = new Date(Date.UTC(year, index - 1 + step, 1));
  return next.toISOString().slice(0, 7);
}

export function ReservationCalendar({
  date,
  people,
  onSelect,
}: {
  date: string;
  people: number;
  onSelect: (date: string) => void;
}) {
  const [month, setMonth] = useState(() => currentDate().slice(0, 7));
  const [data, setData] = useState<ReservationCalendarData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  useEffect(() => {
    let live = true;
    reservationsService
      .calendar(month, people)
      .then((result) => {
        if (!live) return;
        setData(result);
        setError(false);
      })
      .catch(() => {
        if (live) {
          setData(null);
          setError(true);
        }
      })
      .finally(() => {
        if (live) setLoading(false);
      });
    return () => {
      live = false;
    };
  }, [month, people]);

  const [year, number] = month.split("-").map(Number);
  const firstDay = new Date(Date.UTC(year, number - 1, 1));
  const startOffset = (firstDay.getUTCDay() + 6) % 7;
  const days = new Date(Date.UTC(year, number, 0)).getUTCDate();
  const monthLabel = new Intl.DateTimeFormat("es-AR", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(firstDay);
  const [today] = useState(currentDate);
  const limit = new Date(`${today}T12:00:00Z`);
  limit.setUTCDate(limit.getUTCDate() + (data?.maxAdvanceDays || 30));
  const lastMonth = limit.toISOString().slice(0, 7);
  const enabled = new Set(data?.dates || []);
  return (
    <div
      className="rounded-xl border border-[#e8d9cb] bg-[#fcfaf7] p-3"
      aria-label="Fechas disponibles"
    >
      <div className="mb-3 flex items-center justify-between">
        <button
          type="button"
          aria-label="Mes anterior"
          disabled={month <= today.slice(0, 7)}
          onClick={() => {
            setLoading(true);
            setMonth(moveMonth(month, -1));
          }}
          className="grid size-10 place-items-center rounded-lg bg-white disabled:opacity-30"
        >
          <ChevronLeft size={18} />
        </button>
        <strong className="capitalize">{monthLabel}</strong>
        <button
          type="button"
          aria-label="Mes siguiente"
          disabled={month >= lastMonth}
          onClick={() => {
            setLoading(true);
            setMonth(moveMonth(month, 1));
          }}
          className="grid size-10 place-items-center rounded-lg bg-white disabled:opacity-30"
        >
          <ChevronRight size={18} />
        </button>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center">
        {week.map((label) => (
          <span key={label} className="py-1 text-xs font-bold text-[#8b7969]">
            {label}
          </span>
        ))}
        {Array.from({ length: startOffset }, (_, index) => (
          <span key={`empty-${index}`} />
        ))}
        {Array.from({ length: days }, (_, index) => {
          const value = `${month}-${String(index + 1).padStart(2, "0")}`;
          const active = enabled.has(value);
          return (
            <button
              key={value}
              type="button"
              aria-label={new Date(`${value}T12:00:00Z`).toLocaleDateString(
                "es-AR",
                {
                  day: "numeric",
                  month: "long",
                  year: "numeric",
                  timeZone: "UTC",
                },
              )}
              aria-pressed={date === value}
              disabled={!active || loading}
              onClick={() => onSelect(value)}
              className={`aspect-square min-h-9 rounded-lg text-sm font-semibold ${date === value && active ? "bg-[#D95A2B] text-white" : active ? "bg-white text-[#3c3027] hover:bg-orange-100" : "text-[#bdb3a9]"} disabled:cursor-not-allowed`}
            >
              {index + 1}
            </button>
          );
        })}
      </div>
      {loading ? (
        <p className="mt-2 text-xs text-[#746d65]">Consultando fechas…</p>
      ) : error ? (
        <p role="alert" className="mt-2 text-xs text-red-700">
          No pudimos consultar las fechas.
        </p>
      ) : !data?.enabled ? (
        <p className="mt-2 text-xs text-[#87502f]">
          Reservas online desactivadas.
        </p>
      ) : !data.dates.length ? (
        <p className="mt-2 text-xs text-[#87502f]">
          No hay días disponibles en este mes.
        </p>
      ) : (
        <p className="mt-2 text-xs text-[#746d65]">
          Solo podés elegir los días habilitados.
        </p>
      )}
    </div>
  );
}
