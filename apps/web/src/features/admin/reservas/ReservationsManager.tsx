"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  CalendarDays,
  CalendarClock,
  CheckCircle2,
  Clock3,
  Plus,
  UsersRound,
} from "lucide-react";
import {
  reservationsService,
  type Reservation,
  type ReservationStatus,
  RESERVATION_STATUS_LABEL as labels,
} from "@/services/reservations.service";
import {
  tablesService,
  type Furniture,
  type TableZone,
} from "@/services/tables.service";
import { initializeSocket } from "@/lib/socket-client";
import { getApiError } from "@/utils/apiError";
import { ReservationForm } from "./ReservationForm";
import { ReservationSettings } from "./ReservationSettings";

const today = () =>
  new Date(Date.now() - 10_800_000).toISOString().slice(0, 10);
const actions: Partial<
  Record<ReservationStatus, { status: ReservationStatus; label: string }[]>
> = {
  pending: [
    { status: "confirmed", label: "Confirmar" },
    { status: "rejected", label: "Rechazar" },
    { status: "cancelled", label: "Cancelar" },
  ],
  confirmed: [
    { status: "present", label: "Marcar presente" },
    { status: "no_show", label: "No asistió" },
    { status: "cancelled", label: "Cancelar" },
  ],
  present: [
    { status: "finished", label: "Finalizar" },
    { status: "cancelled", label: "Cancelar" },
  ],
};
function localTime(value: string) {
  return new Date(value).toLocaleTimeString("es-AR", {
    timeZone: "America/Argentina/Cordoba",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function ReservationsManager() {
  const [tab, setTab] = useState<"agenda" | "settings">("agenda");
  const [view, setView] = useState<"list" | "timeline">("list");
  const [date, setDate] = useState(today);
  const [status, setStatus] = useState("");
  const [zoneId, setZoneId] = useState("");
  const [tableId, setTableId] = useState("");
  const [search, setSearch] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [items, setItems] = useState<Reservation[]>([]);
  const [dayItems, setDayItems] = useState<Reservation[]>([]);
  const [zones, setZones] = useState<TableZone[]>([]);
  const [tables, setTables] = useState<Furniture[]>([]);
  const [form, setForm] = useState<Reservation | "new" | null>(null);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const load = useCallback(() => {
    reservationsService
      .list({
        date,
        status: status || undefined,
        zoneId: zoneId || undefined,
        tableId: tableId || undefined,
        search: search || undefined,
      })
      .then(setItems)
      .catch((err) =>
        setError(getApiError(err, "No pudimos cargar las reservas")),
      );
  }, [date, status, zoneId, tableId, search]);
  const loadDay = useCallback(() => {
    reservationsService
      .list({ date })
      .then(setDayItems)
      .catch(() => {});
  }, [date]);
  useEffect(() => {
    const timer = setTimeout(() => setSearch(searchInput), 300);
    return () => clearTimeout(timer);
  }, [searchInput]);
  useEffect(() => {
    load();
  }, [load]);
  useEffect(() => {
    loadDay();
  }, [loadDay]);
  useEffect(() => {
    tablesService
      .zones()
      .then(setZones)
      .catch(() => {});
  }, []);
  useEffect(() => {
    if (zoneId)
      tablesService
        .furniture(zoneId)
        .then(setTables)
        .catch(() => {});
  }, [zoneId]);
  const closeForm = useCallback(() => setForm(null), []);
  useEffect(() => {
    const socket = initializeSocket();
    socket.emit("join-kitchen");
    const refresh = () => {
      load();
      loadDay();
    };
    socket.on("reservation-updated", refresh);
    return () => {
      socket.off("reservation-updated", refresh);
    };
  }, [load, loadDay]);
  const metrics = useMemo(
    () => ({
      count: dayItems.length,
      people: dayItems
        .filter((item) =>
          ["pending", "confirmed", "present"].includes(item.status),
        )
        .reduce((sum, item) => sum + item.people, 0),
      pending: dayItems.filter((item) => item.status === "pending").length,
      confirmed: dayItems.filter((item) => item.status === "confirmed").length,
      present: dayItems.filter((item) => item.status === "present").length,
    }),
    [dayItems],
  );
  const metricsCards = [
    [CalendarClock, "Reservas", metrics.count],
    [UsersRound, "Personas esperadas", metrics.people],
    [Clock3, "Pendientes", metrics.pending],
    [CheckCircle2, "Confirmadas", metrics.confirmed],
    [UsersRound, "Presentes", metrics.present],
  ] as const;
  const changeStatus = async (item: Reservation, next: ReservationStatus) => {
    setBusy(item._id);
    setError("");
    try {
      await reservationsService.status(item._id, next);
      load();
      loadDay();
    } catch (err) {
      setError(getApiError(err, "No pudimos actualizar la reserva"));
    } finally {
      setBusy("");
    }
  };
  const groups = useMemo(() => {
    const map = new Map<string, Reservation[]>();
    for (const item of items) {
      const time = localTime(item.start);
      map.set(time, [...(map.get(time) || []), item]);
    }
    return [...map.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [items]);
  const card = (item: Reservation) => (
    <article
      key={item._id}
      className="rounded-xl border border-[#e8ded3] bg-white p-4 shadow-sm"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="font-bold">
            {localTime(item.start)} · {item.customer.name}{" "}
            <span className="text-sm font-normal text-[#85796d]">
              ({item.people} personas)
            </span>
          </p>
          <p className="mt-1 text-sm text-[#6b6058]">
            {item.tableSnapshot.zoneName} · {item.tableSnapshot.furnitureName} ·{" "}
            {item.code}
          </p>
          <p className="mt-1 text-xs text-[#85796d]">
            {item.customer.phone}
            {item.customer.email ? ` · ${item.customer.email}` : ""} ·{" "}
            {item.source === "public" ? "Web" : "Administración"}
          </p>
        </div>
        <span
          className={`rounded-full px-3 py-1 text-xs font-bold ${item.status === "present" ? "bg-orange-100 text-orange-800" : item.status === "confirmed" ? "bg-blue-100 text-blue-800" : item.status === "pending" ? "bg-amber-100 text-amber-800" : "bg-gray-100 text-gray-700"}`}
        >
          {labels[item.status]}
        </span>
      </div>
      {item.customer.notes && (
        <p className="mt-3 rounded-lg bg-[#faf6f1] p-2 text-sm">
          {item.customer.notes}
        </p>
      )}
      <div className="mt-4 flex flex-wrap gap-2">
        {actions[item.status]?.map((action) => (
          <button
            key={action.status}
            disabled={busy === item._id}
            onClick={() => changeStatus(item, action.status)}
            className="min-h-10 rounded-lg border border-[#dfd5ca] px-3 text-xs font-bold disabled:opacity-50"
          >
            {action.label}
          </button>
        ))}
        {["pending", "confirmed"].includes(item.status) && (
          <button
            disabled={busy === item._id}
            onClick={() => setForm(item)}
            className="min-h-10 rounded-lg border border-[#dfd5ca] px-3 text-xs font-bold"
          >
            Editar
          </button>
        )}
      </div>
    </article>
  );
  return (
    <main className="cart-bg min-h-screen p-3 text-[#302820] md:p-6">
      <div className="mx-auto max-w-6xl">
        <header className="mb-5 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="flex items-center gap-2 font-[var(--font-montserrat)] text-2xl font-extrabold">
              <CalendarDays className="text-[#D95A2B]" /> Reservas
            </h1>
            <p className="mt-1 text-sm text-[#746d65]">
              Organizá la llegada de clientes y la disponibilidad de las mesas.
            </p>
          </div>
          {tab === "agenda" && (
            <button
              onClick={() => setForm("new")}
              className="flex min-h-11 items-center gap-2 rounded-xl bg-[#D95A2B] px-4 font-bold text-white"
            >
              <Plus size={18} /> Nueva reserva
            </button>
          )}
        </header>
        <div className="mb-5 flex gap-2">
          <button
            onClick={() => setTab("agenda")}
            className={`rounded-xl px-4 py-2 text-sm font-bold ${tab === "agenda" ? "bg-[#D95A2B] text-white" : "bg-white"}`}
          >
            Agenda
          </button>
          <button
            onClick={() => setTab("settings")}
            className={`rounded-xl px-4 py-2 text-sm font-bold ${tab === "settings" ? "bg-[#D95A2B] text-white" : "bg-white"}`}
          >
            Configuración
          </button>
        </div>
        {error && (
          <p
            role="alert"
            className="mb-4 rounded-xl bg-red-50 p-3 text-sm text-red-700"
          >
            {error}
          </p>
        )}
        {tab === "settings" ? (
          <ReservationSettings />
        ) : (
          <>
            <div className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
              {metricsCards.map(([Icon, label, value], index) => (
                <div
                  key={index}
                  className="rounded-xl border border-[#ebdfd2] bg-white p-4 shadow-sm"
                >
                  <div className="flex items-center gap-2 text-sm text-[#746d65]">
                    <Icon size={17} className="text-[#D95A2B]" />
                    {label}
                  </div>
                  <strong className="mt-2 block text-2xl">{value}</strong>
                </div>
              ))}
            </div>
            <div className="mb-5 grid gap-3 rounded-2xl bg-white p-4 shadow-sm sm:grid-cols-2 lg:grid-cols-5">
              <label className="text-sm font-semibold">
                Fecha
                <input
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="mt-1 w-full rounded-lg border p-2"
                />
              </label>
              <label className="text-sm font-semibold">
                Estado
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value)}
                  className="mt-1 w-full rounded-lg border p-2"
                >
                  <option value="">Todos</option>
                  {Object.entries(labels).map(([key, label]) => (
                    <option key={key} value={key}>
                      {label}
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
                  className="mt-1 w-full rounded-lg border p-2"
                >
                  <option value="">Todas</option>
                  {zones.map((zone) => (
                    <option key={zone._id} value={zone._id}>
                      {zone.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-sm font-semibold">
                Mesa
                <select
                  value={tableId}
                  onChange={(e) => setTableId(e.target.value)}
                  className="mt-1 w-full rounded-lg border p-2"
                >
                  <option value="">Todas</option>
                  {tables.map((table) => (
                    <option key={table._id} value={table._id}>
                      {table.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-sm font-semibold">
                Buscar
                <input
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Nombre, teléfono o código"
                  className="mt-1 w-full rounded-lg border p-2"
                />
              </label>
            </div>
            <div className="mb-4 flex gap-2">
              <button
                onClick={() => setView("list")}
                className={`rounded-lg px-4 py-2 text-sm font-bold ${view === "list" ? "bg-white text-[#D95A2B] shadow-sm" : "text-[#746d65]"}`}
              >
                Lista
              </button>
              <button
                onClick={() => setView("timeline")}
                className={`rounded-lg px-4 py-2 text-sm font-bold ${view === "timeline" ? "bg-white text-[#D95A2B] shadow-sm" : "text-[#746d65]"}`}
              >
                Agenda por horarios
              </button>
            </div>
            {!items.length ? (
              <p className="rounded-2xl bg-white p-8 text-sm text-[#746d65]">
                No hay reservas para esta fecha y filtros.
              </p>
            ) : view === "list" ? (
              <div className="grid gap-3 md:grid-cols-2">{items.map(card)}</div>
            ) : (
              <div className="space-y-5">
                {groups.map(([time, entries]) => (
                  <section
                    key={time}
                    className="grid gap-3 md:grid-cols-[100px_1fr]"
                  >
                    <h2 className="pt-2 text-xl font-extrabold text-[#D95A2B]">
                      {time}
                    </h2>
                    <div className="grid gap-3 md:grid-cols-2">
                      {entries.map(card)}
                    </div>
                  </section>
                ))}
              </div>
            )}
          </>
        )}
        {form && (
          <ReservationForm
            reservation={form === "new" ? undefined : form}
            onClose={closeForm}
            onSaved={() => {
              load();
              loadDay();
            }}
          />
        )}
      </div>
    </main>
  );
}
