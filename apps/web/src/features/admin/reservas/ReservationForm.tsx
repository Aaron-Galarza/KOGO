"use client";

import { useEffect, useRef, useState } from "react";
import {
  reservationsService,
  type Reservation,
} from "@/services/reservations.service";
import {
  tablesService,
  type Furniture,
  type TableZone,
} from "@/services/tables.service";
import { getApiError } from "@/utils/apiError";

const argentinaDate = () =>
  new Date(Date.now() - 10_800_000).toISOString().slice(0, 10);
const localDate = (value: string) =>
  new Date(new Date(value).getTime() - 10_800_000).toISOString().slice(0, 10);
const localTime = (value: string) =>
  new Date(new Date(value).getTime() - 10_800_000).toISOString().slice(11, 16);
const field =
  "mt-1 w-full rounded-lg border border-[#dfd5ca] bg-white p-2 focus:border-[#D95A2B] focus:outline-none";

export function ReservationForm({
  reservation,
  onClose,
  onSaved,
}: {
  reservation?: Reservation;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [date, setDate] = useState(
    reservation ? localDate(reservation.start) : argentinaDate,
  );
  const [time, setTime] = useState(
    reservation ? localTime(reservation.start) : "",
  );
  const [people, setPeople] = useState(reservation?.people || 2);
  const [zoneId, setZoneId] = useState("");
  const [tableId, setTableId] = useState(reservation?.tableId || "");
  const [customer, setCustomer] = useState(
    reservation?.customer || { name: "", phone: "", email: "", notes: "" },
  );
  const [zones, setZones] = useState<TableZone[]>([]);
  const [tables, setTables] = useState<Furniture[]>([]);
  const [times, setTimes] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);
  const busyRef = useRef(false);
  useEffect(() => {
    busyRef.current = busy;
  }, [busy]);
  useEffect(() => {
    tablesService
      .zones()
      .then(async (areas) => {
        setZones(areas);
        if (reservation) {
          const furniture = await Promise.all(
            areas.map((zone) => tablesService.furniture(zone._id)),
          );
          const matching = areas.find((_, index) =>
            furniture[index].some((table) => table._id === reservation.tableId),
          );
          if (matching) setZoneId(matching._id);
        }
      })
      .catch(() => setError("No pudimos cargar las zonas."));
  }, [reservation]);
  useEffect(() => {
    if (zoneId)
      tablesService
        .furniture(zoneId)
        .then(setTables)
        .catch(() => setError("No pudimos cargar las mesas."));
  }, [zoneId]);
  useEffect(() => {
    let live = true;
    reservationsService
      .adminAvailability(date, people)
      .then((result) => {
        if (live) setTimes(result.times);
      })
      .catch(() => {
        if (live) setTimes([]);
      });
    return () => {
      live = false;
    };
  }, [date, people]);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    dialogRef.current?.focus();
    const keydown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !busyRef.current) onClose();
      if (event.key !== "Tab") return;
      const focusable = dialogRef.current?.querySelectorAll<HTMLElement>(
        "button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled])",
      );
      if (!focusable?.length) return;
      const first = focusable[0],
        last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", keydown);
    return () => {
      document.removeEventListener("keydown", keydown);
      previous?.focus();
    };
  }, [onClose]);
  const save = async () => {
    setError("");
    if (
      !time ||
      !tableId ||
      (!reservation && (!customer.name.trim() || !customer.phone.trim()))
    ) {
      setError("Completá horario, mesa y contacto.");
      return;
    }
    setBusy(true);
    try {
      if (reservation)
        await reservationsService.edit(reservation._id, {
          date,
          time,
          people,
          tableId,
        });
      else
        await reservationsService.createAdmin({
          date,
          time,
          people,
          tableId,
          customer,
        });
      onSaved();
      onClose();
    } catch (error) {
      setError(getApiError(error, "No pudimos guardar la reserva."));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={reservation ? "Editar reserva" : "Nueva reserva"}
      ref={dialogRef}
      tabIndex={-1}
      className="fixed inset-0 z-[1200] grid place-items-center bg-black/50 p-3"
    >
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-5 shadow-xl">
        <h2 className="mb-4 text-xl font-extrabold">
          {reservation ? "Editar reserva" : "Nueva reserva"}
        </h2>
        {error && (
          <p
            role="alert"
            className="mb-3 rounded-lg bg-red-50 p-3 text-sm text-red-700"
          >
            {error}
          </p>
        )}
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="text-sm font-semibold">
            Fecha
            <input
              type="date"
              min={argentinaDate()}
              value={date}
              onChange={(e) => {
                setDate(e.target.value);
                setTime("");
              }}
              className={field}
            />
          </label>
          <label className="text-sm font-semibold">
            Personas
            <input
              type="number"
              min={1}
              max={100}
              value={people}
              onChange={(e) => setPeople(Number(e.target.value))}
              className={field}
            />
          </label>
          <label className="text-sm font-semibold">
            Horario
            <select
              value={time}
              onChange={(e) => setTime(e.target.value)}
              className={field}
            >
              <option value="">Elegí horario</option>
              {[
                ...new Set([
                  ...times,
                  ...(reservation ? [localTime(reservation.start)] : []),
                ]),
              ]
                .sort()
                .map((value) => (
                  <option key={value} value={value}>
                    {value}
                  </option>
                ))}
            </select>
          </label>
          <label className="text-sm font-semibold">
            Zona
            <select
              value={zoneId}
              onChange={(e) => {
                setZoneId(e.target.value);
                setTableId("");
                setTables([]);
              }}
              className={field}
            >
              <option value="">Elegí zona</option>
              {zones.map((zone) => (
                <option key={zone._id} value={zone._id}>
                  {zone.name}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm font-semibold sm:col-span-2">
            Mesa o barra
            <select
              value={tableId}
              onChange={(e) => setTableId(e.target.value)}
              className={field}
            >
              <option value="">Elegí mesa</option>
              {tables
                .filter(
                  (table) => !table.unavailable && table.capacity >= people,
                )
                .map((table) => (
                  <option key={table._id} value={table._id}>
                    {table.name} · {table.capacity} lugares
                  </option>
                ))}
            </select>
          </label>
          {!reservation && (
            <>
              <label className="text-sm font-semibold">
                Nombre y apellido
                <input
                  maxLength={100}
                  value={customer.name}
                  onChange={(e) =>
                    setCustomer({ ...customer, name: e.target.value })
                  }
                  className={field}
                />
              </label>
              <label className="text-sm font-semibold">
                Teléfono
                <input
                  type="tel"
                  maxLength={30}
                  value={customer.phone}
                  onChange={(e) =>
                    setCustomer({ ...customer, phone: e.target.value })
                  }
                  className={field}
                />
              </label>
              <label className="text-sm font-semibold">
                Correo (opcional)
                <input
                  type="email"
                  maxLength={160}
                  value={customer.email}
                  onChange={(e) =>
                    setCustomer({ ...customer, email: e.target.value })
                  }
                  className={field}
                />
              </label>
              <label className="text-sm font-semibold sm:col-span-2">
                Observaciones (opcional)
                <textarea
                  maxLength={500}
                  value={customer.notes}
                  onChange={(e) =>
                    setCustomer({ ...customer, notes: e.target.value })
                  }
                  className={field}
                />
              </label>
            </>
          )}
        </div>
        <p className="mt-4 text-xs text-[#746d65]">
          El servidor comprueba horario, capacidad y superposición al guardar.
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <button
            disabled={busy}
            onClick={onClose}
            className="min-h-11 rounded-lg border px-4 font-bold"
          >
            Cancelar
          </button>
          <button
            disabled={busy}
            onClick={save}
            className="min-h-11 rounded-lg bg-[#D95A2B] px-5 font-bold text-white disabled:opacity-50"
          >
            {busy ? "Guardando…" : "Guardar reserva"}
          </button>
        </div>
      </div>
    </div>
  );
}
