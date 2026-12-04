"use client";

import { X } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import {
  reservationsService,
  RESERVATION_STATUS_LABEL,
  type Reservation,
} from "@/services/reservations.service";
import type { Furniture } from "@/services/tables.service";
import type { Order } from "@/types";
import { formatCurrency } from "@/utils/format";

const statusLabel: Record<Order["status"], string> = {
  pending: "Pendiente",
  confirmed: "Confirmado",
  preparing: "En preparación",
  ready: "Listo",
  delivered: "Entregado",
  cancelled: "Cancelado",
};

interface TableOrdersProps {
  table: Furniture;
  orders: Order[];
  updatingId: string | null;
  onClose: () => void;
  onStatusChange: (order: Order, status: Order["status"]) => void;
}

export function TableOrders({
  table,
  orders,
  updatingId,
  onClose,
  onStatusChange,
}: TableOrdersProps) {
  const [reservations, setReservations] = useState<Reservation[]>([]);
  useEffect(() => {
    reservationsService
      .table(table._id)
      .then(setReservations)
      .catch(() => setReservations([]));
  }, [table._id]);
  return (
    <section className="mt-5 border-t border-[#eee4d8] pt-5">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="font-bold">Pedidos de {table.name}</h3>
          <p className="text-xs text-[#817970]">
            {orders.length} pedidos asociados · {table.activeOrders} activos
          </p>
        </div>
        <button type="button" onClick={onClose} aria-label="Cerrar detalle">
          <X size={18} />
        </button>
      </div>
      <div className="mt-4 rounded-xl bg-blue-50 p-4">
        <h4 className="font-bold">Reservas de esta mesa</h4>
        {reservations.length ? (
          reservations.map((reservation) => (
            <p key={reservation._id} className="mt-2 text-sm">
              {new Date(reservation.start).toLocaleString("es-AR", {
                timeZone: "America/Argentina/Cordoba",
              })}{" "}
              · {reservation.people} personas ·{" "}
              {RESERVATION_STATUS_LABEL[reservation.status]} ·{" "}
              {reservation.customer.name}
            </p>
          ))
        ) : (
          <p className="mt-2 text-sm text-[#746d65]">
            No hay reservas activas o próximas.
          </p>
        )}
        <Link
          href="/admin/reservas"
          className="mt-3 inline-block text-sm font-bold text-blue-700 underline"
        >
          Gestionar reservas
        </Link>
      </div>
      <div className="mt-3 grid gap-3 lg:grid-cols-2">
        {orders.map((order) => (
          <article
            key={order._id}
            className="rounded-xl border border-[#eee4d8] p-4"
          >
            <div className="flex justify-between gap-2">
              <div>
                <p className="text-xs font-semibold text-[#D95A2B]">
                  #{order._id?.slice(-6).toUpperCase()} ·{" "}
                  {order.createdAt
                    ? new Date(order.createdAt).toLocaleString("es-AR")
                    : ""}
                </p>
                <b>{order.customer.name}</b>
              </div>
              <b>{formatCurrency(order.total)}</b>
            </div>
            <div className="mt-2 space-y-1 text-xs text-[#5f5953]">
              {order.items.map((item, index) => (
                <p key={index}>
                  {item.quantity}× {item.title}
                  {item.ingredientes?.length
                    ? ` · ${item.ingredientes.map((ingredient) => ingredient.ingredienteNombre).join(", ")}`
                    : ""}
                  {item.additionals?.length
                    ? ` · ${item.additionals.map((addon) => addon.name).join(", ")}`
                    : ""}
                </p>
              ))}
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
              <span className="rounded-full bg-[#f7efe7] px-2 py-1">
                {statusLabel[order.status]}
              </span>
              <span className="rounded-full bg-[#f4f4f4] px-2 py-1">
                Pago: {order.paymentStatus || "sin acreditar"}
              </span>
            </div>
            {!["delivered", "cancelled"].includes(order.status) && (
              <label className="mt-3 block text-xs font-semibold">
                Actualizar pedido
                <select
                  value={order.status}
                  disabled={updatingId === order._id}
                  onChange={(event) => {
                    const status = event.target.value as Order["status"];
                    if (
                      ["delivered", "cancelled"].includes(status) &&
                      !window.confirm(
                        `¿Marcar este pedido como ${statusLabel[status].toLowerCase()}?`,
                      )
                    )
                      return;
                    onStatusChange(order, status);
                  }}
                  className="mt-1 w-full rounded-lg border border-[#e8ded2] bg-white px-3 py-2 text-sm"
                >
                  {(
                    [
                      "pending",
                      "confirmed",
                      "preparing",
                      "ready",
                      "delivered",
                      "cancelled",
                    ] as const
                  ).map((status) => (
                    <option key={status} value={status}>
                      {statusLabel[status]}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </article>
        ))}
        {!orders.length && (
          <p className="text-sm text-[#817970]">
            Todavía no hay pedidos asociados.
          </p>
        )}
      </div>
    </section>
  );
}
