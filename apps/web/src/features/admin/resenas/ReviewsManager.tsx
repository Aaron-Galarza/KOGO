"use client";

import { useCallback, useEffect, useState } from "react";
import { Star, MessageSquareText } from "lucide-react";
import {
  reviewsService,
  type Review,
  type ReviewStatus,
} from "@/services/reviews.service";
import { getApiError } from "@/utils/apiError";

const labels: Record<ReviewStatus, string> = {
  pending: "Pendiente",
  published: "Publicada",
  hidden: "Oculta",
  rejected: "Rechazada",
};
export function ReviewsManager() {
  const [items, setItems] = useState<Review[]>([]);
  const [status, setStatus] = useState("");
  const [rating, setRating] = useState("");
  const [date, setDate] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const load = useCallback(() => {
    reviewsService
      .admin({ status, rating, date })
      .then(setItems)
      .catch((error) =>
        setError(getApiError(error, "No pudimos cargar las reseñas")),
      );
  }, [status, rating, date]);
  useEffect(() => {
    load();
  }, [load]);
  const moderate = async (item: Review, next: ReviewStatus) => {
    setBusy(item._id);
    setError("");
    try {
      await reviewsService.status(item._id, next);
      load();
    } catch (error) {
      setError(getApiError(error, "No pudimos cambiar el estado"));
    } finally {
      setBusy("");
    }
  };
  const respond = async (item: Review) => {
    setBusy(item._id);
    setError("");
    try {
      await reviewsService.respond(
        item._id,
        drafts[item._id] ?? item.response ?? "",
      );
      load();
    } catch (error) {
      setError(getApiError(error, "No pudimos guardar la respuesta"));
    } finally {
      setBusy("");
    }
  };
  const remove = async (item: Review) => {
    if (!window.confirm("¿Eliminar definitivamente esta reseña?")) return;
    setBusy(item._id);
    try {
      await reviewsService.remove(item._id);
      load();
    } catch (error) {
      setError(getApiError(error, "No pudimos eliminarla"));
    } finally {
      setBusy("");
    }
  };
  return (
    <main className="cart-bg min-h-screen p-4 text-[#302820] md:p-6">
      <div className="mx-auto max-w-6xl">
        <header className="mb-6">
          <h1 className="flex items-center gap-2 font-[var(--font-montserrat)] text-2xl font-extrabold">
            <Star className="text-[#D95A2B]" /> Reseñas
          </h1>
          <p className="mt-1 text-sm text-[#746d65]">
            Moderá opiniones reales y respondé públicamente.
          </p>
        </header>
        {error && (
          <p
            role="alert"
            className="mb-4 rounded-xl bg-red-50 p-3 text-sm text-red-700"
          >
            {error}
          </p>
        )}
        <div className="mb-5 flex flex-wrap gap-3 rounded-2xl bg-white p-4 shadow-sm">
          <label className="text-sm">
            Estado
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              className="ml-2 rounded-lg border p-2"
            >
              <option value="">Todos</option>
              {Object.entries(labels).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm">
            Estrellas
            <select
              value={rating}
              onChange={(e) => setRating(e.target.value)}
              className="ml-2 rounded-lg border p-2"
            >
              <option value="">Todas</option>
              {[1, 2, 3, 4, 5].map((value) => (
                <option key={value} value={value}>
                  {value}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm">
            Fecha
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="ml-2 rounded-lg border p-2"
            />
          </label>
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          {items.map((item) => (
            <article
              key={item._id}
              className="rounded-2xl border border-[#ebdfd2] bg-white p-5 shadow-sm"
            >
              <div className="flex justify-between gap-3">
                <div>
                  <strong>{item.name}</strong>
                  <p className="text-sm text-[#D95A2B]">
                    {"★".repeat(item.rating)}
                    {"☆".repeat(5 - item.rating)}
                  </p>
                </div>
                <span className="h-fit rounded-full bg-[#f8f3ed] px-3 py-1 text-xs font-bold">
                  {labels[item.status]}
                </span>
              </div>
              <p className="my-4 whitespace-pre-wrap text-sm">{item.comment}</p>
              <time className="text-xs text-[#887d72]">
                {new Date(item.createdAt).toLocaleString("es-AR")}
              </time>
              <div className="mt-4 flex flex-wrap gap-2">
                {(["published", "hidden", "rejected"] as ReviewStatus[])
                  .filter((next) => next !== item.status)
                  .map((next) => (
                    <button
                      key={next}
                      disabled={busy === item._id}
                      onClick={() => moderate(item, next)}
                      className="min-h-10 rounded-lg border px-3 text-xs font-bold"
                    >
                      {next === "published"
                        ? "Publicar"
                        : next === "hidden"
                          ? "Ocultar"
                          : "Rechazar"}
                    </button>
                  ))}
                <button
                  disabled={busy === item._id}
                  onClick={() => remove(item)}
                  className="min-h-10 rounded-lg border border-red-200 px-3 text-xs font-bold text-red-700"
                >
                  Eliminar
                </button>
              </div>
              <label className="mt-4 block text-sm font-semibold">
                <MessageSquareText className="mr-1 inline" size={15} />{" "}
                Respuesta pública
                <textarea
                  value={drafts[item._id] ?? item.response ?? ""}
                  onChange={(e) =>
                    setDrafts({ ...drafts, [item._id]: e.target.value })
                  }
                  maxLength={1000}
                  rows={2}
                  className="mt-2 w-full rounded-lg border p-3 font-normal"
                />
              </label>
              <button
                disabled={busy === item._id}
                onClick={() => respond(item)}
                className="mt-2 rounded-lg bg-[#D95A2B] px-4 py-2 text-xs font-bold text-white"
              >
                Guardar respuesta
              </button>
            </article>
          ))}
          {!items.length && (
            <p className="rounded-2xl bg-white p-8 text-sm text-[#746d65]">
              No hay reseñas para estos filtros.
            </p>
          )}
        </div>
      </div>
    </main>
  );
}
