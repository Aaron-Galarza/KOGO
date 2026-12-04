"use client";

import { useEffect, useState } from "react";
import {
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock3,
  MapPinned,
  UsersRound,
} from "lucide-react";
import { TableMap } from "@/features/admin/mesas/TableMap";
import type { Furniture } from "@/services/tables.service";
import {
  reservationsService,
  type Availability,
  type ReservationTable,
} from "@/services/reservations.service";
import { getApiError } from "@/utils/apiError";
import { ReservationCalendar } from "./ReservationCalendar";

const argentinaDate = () =>
  new Date(Date.now() - 3 * 60 * 60 * 1000).toISOString().slice(0, 10);
const classField =
  "w-full rounded-xl border border-[#dfd5ca] bg-white px-4 py-3 text-[#312b26] outline-none focus:border-[#D95A2B] focus:ring-2 focus:ring-[#D95A2B]/20";
const classCard = "rounded-2xl border border-[#ebdfd2] bg-white p-5 shadow-sm";

export function ReservationBooking() {
  const [step, setStep] = useState(1);
  const [date, setDate] = useState(argentinaDate);
  const [people, setPeople] = useState(2);
  const [time, setTime] = useState("");
  const [zoneId, setZoneId] = useState("");
  const [tableId, setTableId] = useState("");
  const [view, setView] = useState<"list" | "map">("list");
  const [customer, setCustomer] = useState({
    name: "",
    phone: "",
    email: "",
    notes: "",
  });
  const [availability, setAvailability] = useState<Availability | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<{
    code: string;
    status: string;
    table: string;
    zone: string;
  } | null>(null);

  useEffect(() => {
    let active = true;
    reservationsService
      .availability(date, people, time || undefined)
      .then((data) => {
        if (!active) return;
        setAvailability(data);
        setError("");
        if (time && !data.times.includes(time)) {
          setTime("");
          setZoneId("");
          setTableId("");
        }
      })
      .catch((err) => {
        if (active)
          setError(getApiError(err, "No pudimos consultar los horarios"));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [date, people, time]);

  const zone = availability?.zones.find((entry) => entry._id === zoneId);
  const table = zone?.tables.find((entry) => entry._id === tableId);

  const submit = async () => {
    if (!zoneId || !time || !customer.name.trim() || !customer.phone.trim()) {
      setError("Completá los datos de la reserva.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      const created = await reservationsService.create({
        date,
        time,
        people,
        zoneId,
        ...(tableId ? { tableId } : {}),
        customer,
      });
      setResult(created);
      setStep(5);
    } catch (err) {
      setError(
        getApiError(
          err,
          "No pudimos confirmar la reserva. Revisá la disponibilidad.",
        ),
      );
      setStep(2);
    } finally {
      setSaving(false);
    }
  };

  const mapItems: Furniture[] = (zone?.tables || []).map(
    (item: ReservationTable) => ({
      ...item,
      code: "",
      unavailable: !item.available,
      status: item.available ? "free" : "unavailable",
      activeOrders: 0,
      activeTotal: 0,
    }),
  );
  const heading = [
    "",
    "Elegí cuándo venir",
    "Elegí tu lugar",
    "Dejanos tus datos",
    "Revisá tu reserva",
    "Reserva recibida",
  ][step];

  return (
    <main className="min-h-screen bg-[#f8f3ed] px-4 pb-20 pt-8 text-[#302820] sm:px-6">
      <div className="mx-auto max-w-5xl">
        <div className="mb-8 rounded-[28px] bg-[#382920] px-6 py-9 text-white sm:px-10 sm:py-12">
          <p className="mb-2 text-sm font-semibold text-[#f6b28c]">
            Tu lugar en KOGO
          </p>
          <h1 className="max-w-xl font-[var(--font-montserrat)] text-3xl font-extrabold leading-tight sm:text-5xl">
            Reservá una mesa para compartir.
          </h1>
          <p className="mt-4 max-w-xl text-sm leading-6 text-[#eee0d3] sm:text-base">
            Elegí horario, zona y mesa en unos pasos. Te mostramos la
            disponibilidad real antes de confirmar.
          </p>
        </div>
        <nav
          aria-label="Pasos de la reserva"
          className="mb-7 grid grid-cols-4 gap-2"
        >
          {["Horario", "Mesa", "Contacto", "Confirmar"].map((label, index) => (
            <div
              key={label}
              className={`rounded-xl px-2 py-3 text-center text-xs font-bold sm:text-sm ${step >= index + 1 ? "bg-[#D95A2B] text-white" : "bg-white text-[#877b70]"}`}
            >
              {index + 1}. {label}
            </div>
          ))}
        </nav>
        <div className="mb-5 flex items-center gap-3">
          <span className="grid size-11 place-items-center rounded-xl bg-orange-100 text-[#b84d26]">
            {step === 1 ? (
              <CalendarDays />
            ) : step === 2 ? (
              <MapPinned />
            ) : step === 3 ? (
              <UsersRound />
            ) : (
              <Check />
            )}
          </span>
          <h2 className="font-[var(--font-montserrat)] text-2xl font-extrabold">
            {heading}
          </h2>
        </div>
        {error && (
          <p
            role="alert"
            className="mb-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700"
          >
            {error}
          </p>
        )}
        {step === 1 && (
          <section className={`${classCard} grid gap-5 sm:grid-cols-2`}>
            <label className="space-y-2 text-sm font-semibold">
              <span>Personas</span>
              <select
                className={classField}
                value={people}
                onChange={(event) => {
                  setLoading(true);
                  setPeople(Number(event.target.value));
                  setDate(argentinaDate());
                  setTime("");
                  setZoneId("");
                  setTableId("");
                }}
              >
                {Array.from(
                  { length: Math.min(availability?.maxPeople || 12, 100) },
                  (_, index) => (
                    <option key={index} value={index + 1}>
                      {index + 1} {index === 0 ? "persona" : "personas"}
                    </option>
                  ),
                )}
              </select>
            </label>
            <div className="space-y-2 text-sm font-semibold">
              <p>Fecha</p>
              <ReservationCalendar
                key={people}
                date={date}
                people={people}
                onSelect={(value) => {
                  setLoading(true);
                  setDate(value);
                  setTime("");
                  setZoneId("");
                  setTableId("");
                }}
              />
            </div>
            <div className="sm:col-span-2">
              <p className="mb-3 text-sm font-semibold">Horarios disponibles</p>
              {loading ? (
                <p className="text-sm text-[#776d64]">Consultando horarios…</p>
              ) : !availability?.enabled ? (
                <p className="rounded-xl bg-orange-50 p-4 text-sm text-[#87502f]">
                  Las reservas online no están habilitadas por ahora.
                </p>
              ) : availability.times.length ? (
                <div className="flex flex-wrap gap-2">
                  {availability.times.map((value) => (
                    <button
                      key={value}
                      type="button"
                      onClick={() => {
                        setLoading(true);
                        setTime(value);
                        setZoneId("");
                        setTableId("");
                      }}
                      className={`min-h-11 rounded-xl border px-4 py-2 text-sm font-bold ${time === value ? "border-[#D95A2B] bg-[#D95A2B] text-white" : "border-[#e4d7cb] bg-[#fbf7f3] text-[#4a3b30]"}`}
                    >
                      {value}
                    </button>
                  ))}
                </div>
              ) : (
                <p className="rounded-xl bg-orange-50 p-4 text-sm text-[#87502f]">
                  No hay horarios disponibles para esa fecha y cantidad de
                  personas.
                </p>
              )}
            </div>
          </section>
        )}
        {step === 2 && (
          <section className={classCard}>
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="font-semibold">
                  {people} personas · {date} · {time}
                </p>
                <p className="text-sm text-[#746d65]">
                  Las mesas en gris no están disponibles para este horario.
                </p>
              </div>
              <div className="flex rounded-xl bg-[#f6f1eb] p-1">
                <button
                  className={`rounded-lg px-4 py-2 text-sm ${view === "list" ? "bg-white font-bold shadow-sm" : ""}`}
                  onClick={() => setView("list")}
                >
                  Lista
                </button>
                <button
                  className={`rounded-lg px-4 py-2 text-sm ${view === "map" ? "bg-white font-bold shadow-sm" : ""}`}
                  onClick={() => setView("map")}
                >
                  Mapa
                </button>
              </div>
            </div>
            {loading ? (
              <p>Consultando mesas…</p>
            ) : availability?.zones.length ? (
              <>
                <div className="mb-5 flex flex-wrap gap-2">
                  {availability.zones.map((entry) => (
                    <button
                      key={entry._id}
                      onClick={() => {
                        setZoneId(entry._id);
                        setTableId("");
                      }}
                      className={`min-h-11 rounded-xl px-4 py-2 text-sm font-bold ${zoneId === entry._id ? "bg-[#D95A2B] text-white" : "bg-[#f6f1eb] text-[#4d4035]"}`}
                    >
                      {entry.name}
                    </button>
                  ))}
                </div>
                {zone && (
                  <>
                    <button
                      onClick={() => setTableId("")}
                      className={`mb-4 w-full rounded-xl border p-4 text-left text-sm font-semibold ${!tableId ? "border-[#D95A2B] bg-orange-50" : "border-[#e4d7cb]"}`}
                    >
                      Cualquier mesa disponible{" "}
                      <span className="block font-normal text-[#746d65]">
                        Te asignamos automáticamente un lugar en {zone.name}.
                      </span>
                    </button>
                    {view === "map" ? (
                      <TableMap
                        zoneName={zone.name}
                        items={mapItems}
                        editing={false}
                        selectedId={tableId}
                        isSelectable={(item) => !item.unavailable}
                        onSelect={(id) => {
                          if (
                            zone.tables.some(
                              (item) => item._id === id && item.available,
                            )
                          )
                            setTableId(id);
                        }}
                        onMove={() => {}}
                      />
                    ) : (
                      <div className="grid gap-3 sm:grid-cols-2">
                        {zone.tables.map((item) => (
                          <button
                            key={item._id}
                            disabled={!item.available}
                            onClick={() => setTableId(item._id)}
                            className={`min-h-20 rounded-xl border p-4 text-left ${!item.available ? "cursor-not-allowed bg-gray-100 text-gray-500" : tableId === item._id ? "border-[#D95A2B] bg-orange-50" : "border-[#e4d7cb] bg-white"}`}
                          >
                            <span className="font-bold">{item.name}</span>
                            <span className="ml-3 text-sm">
                              {item.capacity} lugares
                            </span>
                            <span className="block text-xs">
                              {item.available ? "Disponible" : "No disponible"}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                  </>
                )}
              </>
            ) : (
              <p className="rounded-xl bg-orange-50 p-4 text-sm">
                No hay mesas disponibles para este horario. Probá otro.
              </p>
            )}
          </section>
        )}
        {step === 3 && (
          <section className={`${classCard} grid gap-4 sm:grid-cols-2`}>
            <label className="space-y-2 text-sm font-semibold">
              Nombre y apellido
              <input
                className={classField}
                autoComplete="name"
                maxLength={100}
                value={customer.name}
                onChange={(e) =>
                  setCustomer({ ...customer, name: e.target.value })
                }
              />
            </label>
            <label className="space-y-2 text-sm font-semibold">
              Teléfono
              <input
                className={classField}
                type="tel"
                autoComplete="tel"
                maxLength={30}
                value={customer.phone}
                onChange={(e) =>
                  setCustomer({ ...customer, phone: e.target.value })
                }
              />
            </label>
            <label className="space-y-2 text-sm font-semibold">
              Correo electrónico (opcional)
              <input
                className={classField}
                type="email"
                autoComplete="email"
                maxLength={160}
                value={customer.email}
                onChange={(e) =>
                  setCustomer({ ...customer, email: e.target.value })
                }
              />
            </label>
            <label className="space-y-2 text-sm font-semibold sm:col-span-2">
              Solicitudes especiales (opcional)
              <textarea
                className={classField}
                rows={3}
                maxLength={500}
                value={customer.notes}
                onChange={(e) =>
                  setCustomer({ ...customer, notes: e.target.value })
                }
              />
            </label>
          </section>
        )}
        {step === 4 && (
          <section className={classCard}>
            <div className="grid gap-4 sm:grid-cols-2">
              <Summary
                icon={<UsersRound size={18} />}
                title="Personas"
                value={`${people}`}
              />
              <Summary
                icon={<CalendarDays size={18} />}
                title="Fecha y hora"
                value={`${date} a las ${time}`}
              />
              <Summary
                icon={<MapPinned size={18} />}
                title="Lugar"
                value={`${zone?.name} · ${table?.name || "Cualquier mesa disponible"}`}
              />
              <Summary
                icon={<Clock3 size={18} />}
                title="Contacto"
                value={`${customer.name} · ${customer.phone}`}
              />
            </div>
            {customer.email && (
              <p className="mt-5 text-sm text-[#746d65]">
                Correo: {customer.email}
              </p>
            )}
            {customer.notes && (
              <p className="mt-2 text-sm text-[#746d65]">
                Observaciones: {customer.notes}
              </p>
            )}
            <p className="mt-6 rounded-xl bg-orange-50 p-4 text-sm text-[#87502f]">
              La reserva puede quedar pendiente de aprobación. Te mostraremos el
              estado al enviarla.
            </p>
          </section>
        )}
        {step === 5 && result && (
          <section className={`${classCard} text-center`}>
            <Check className="mx-auto mb-4 text-emerald-600" size={42} />
            <p className="text-xl font-extrabold">
              {result.status === "confirmed"
                ? "Reserva confirmada"
                : "Solicitud recibida"}
            </p>
            <p className="mt-2 text-sm text-[#746d65]">
              {result.status === "pending"
                ? "Está pendiente de confirmación del establecimiento."
                : "Te esperamos en KOGO."}
            </p>
            <p className="mx-auto mt-6 max-w-sm rounded-xl bg-[#f8f3ed] p-4 text-lg font-bold">
              Código: {result.code}
            </p>
            <p className="mt-4 text-sm">
              {result.zone} · {result.table} · {date} {time}
            </p>
          </section>
        )}
        {step < 5 && (
          <div className="mt-6 flex justify-between gap-3">
            <button
              type="button"
              disabled={step === 1 || saving}
              onClick={() => {
                setError("");
                setStep(step - 1);
              }}
              className="inline-flex min-h-11 items-center gap-1 rounded-xl border border-[#d9c9ba] bg-white px-5 py-2 font-bold disabled:opacity-40"
            >
              <ChevronLeft size={18} /> Volver
            </button>
            <button
              type="button"
              disabled={
                saving ||
                loading ||
                (step === 1 && !time) ||
                (step === 2 && !zoneId) ||
                (step === 3 &&
                  (!customer.name.trim() || !customer.phone.trim()))
              }
              onClick={() => {
                setError("");
                if (step === 4) void submit();
                else setStep(step + 1);
              }}
              className="inline-flex min-h-11 items-center gap-1 rounded-xl bg-[#D95A2B] px-6 py-2 font-bold text-white disabled:opacity-40"
            >
              {saving
                ? "Guardando…"
                : step === 4
                  ? "Confirmar reserva"
                  : "Continuar"}
              {step < 4 && <ChevronRight size={18} />}
            </button>
          </div>
        )}
      </div>
    </main>
  );
}

function Summary({
  icon,
  title,
  value,
}: {
  icon: React.ReactNode;
  title: string;
  value: string;
}) {
  return (
    <div className="flex items-start gap-3 rounded-xl bg-[#faf6f1] p-4">
      <span className="text-[#D95A2B]">{icon}</span>
      <div>
        <p className="text-xs font-bold text-[#87776b]">{title}</p>
        <p className="mt-1 font-semibold">{value}</p>
      </div>
    </div>
  );
}
