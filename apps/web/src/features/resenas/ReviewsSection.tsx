"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Star } from "lucide-react";
import { reviewsService, type Review } from "@/services/reviews.service";
import { getApiError } from "@/utils/apiError";

export function ReviewsSection() {
  const [data, setData] = useState<{
    items: Review[];
    count: number;
    average: number;
  } | null>(null);
  const [name, setName] = useState("");
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    reviewsService
      .public()
      .then(setData)
      .catch(() => setData({ items: [], count: 0, average: 0 }));
  }, []);
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    try {
      await reviewsService.create({ name, rating, comment });
      setMessage("Gracias. Tu reseña quedó pendiente de moderación.");
      setName("");
      setComment("");
      setRating(5);
    } catch (error) {
      setMessage(getApiError(error, "No pudimos recibir tu reseña."));
    } finally {
      setBusy(false);
    }
  };
  return (
    <section
      className="mx-auto max-w-[1200px] px-4 py-16 text-[#302820]"
      aria-labelledby="reviews-title"
    >
      <div className="mb-8 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2
            id="reviews-title"
            className="font-[var(--font-montserrat)] text-3xl font-extrabold"
          >
            Lo que dicen nuestros clientes
          </h2>
          <p className="mt-2 text-[#746d65]">
            Experiencias compartidas en KOGO.
          </p>
        </div>
        <div className="flex items-center gap-2 rounded-xl bg-white px-4 py-3 font-bold shadow-sm">
          <Star className="fill-[#D95A2B] text-[#D95A2B]" size={20} />
          {data?.count
            ? `${data.average.toFixed(1)} de 5 · ${data.count} opiniones`
            : "Todavía no hay opiniones publicadas"}
        </div>
      </div>
      <div className="grid gap-4 lg:grid-cols-[1fr_330px]">
        <div className="grid content-start gap-4 sm:grid-cols-2">
          {data?.items.map((item) => (
            <article
              key={item._id}
              className="rounded-2xl border border-[#ebdfd2] bg-white p-5 shadow-sm"
            >
              <div className="mb-3 flex items-center justify-between">
                <strong>{item.name}</strong>
                <span
                  aria-label={`${item.rating} de 5 estrellas`}
                  className="text-[#D95A2B]"
                >
                  {"★".repeat(item.rating)}
                  {"☆".repeat(5 - item.rating)}
                </span>
              </div>
              <p className="text-sm leading-6">{item.comment}</p>
              {item.response && (
                <p className="mt-4 rounded-xl bg-orange-50 p-3 text-sm">
                  <strong>KOGO responde:</strong> {item.response}
                </p>
              )}
              <time className="mt-4 block text-xs text-[#8a7f75]">
                {new Date(item.createdAt).toLocaleDateString("es-AR")}
              </time>
            </article>
          ))}
          {data && !data.items.length && (
            <p className="rounded-2xl bg-white p-6 text-sm text-[#746d65]">
              Sé la primera persona en contar tu experiencia.
            </p>
          )}
        </div>
        <form
          onSubmit={submit}
          className="h-fit rounded-2xl border border-[#ebdfd2] bg-white p-5 shadow-sm"
        >
          <h3 className="mb-4 text-lg font-extrabold">Dejá tu reseña</h3>
          <label className="mb-3 block text-sm font-semibold">
            Tu nombre
            <input
              required
              minLength={2}
              maxLength={80}
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="mt-1 w-full rounded-xl border p-3 outline-none focus:border-[#D95A2B]"
            />
          </label>
          <fieldset className="mb-3">
            <legend className="mb-1 text-sm font-semibold">Calificación</legend>
            <div className="flex gap-1">
              {[1, 2, 3, 4, 5].map((value) => (
                <button
                  key={value}
                  type="button"
                  aria-label={`${value} estrellas`}
                  aria-pressed={rating === value}
                  onClick={() => setRating(value)}
                  className="p-1 text-[#D95A2B]"
                >
                  <Star
                    size={29}
                    className={value <= rating ? "fill-[#D95A2B]" : ""}
                  />
                </button>
              ))}
            </div>
          </fieldset>
          <label className="block text-sm font-semibold">
            Comentario
            <textarea
              required
              minLength={10}
              maxLength={1000}
              rows={4}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              className="mt-1 w-full rounded-xl border p-3 outline-none focus:border-[#D95A2B]"
            />
          </label>
          <button
            disabled={busy}
            className="mt-4 min-h-11 w-full rounded-xl bg-[#D95A2B] px-4 font-bold text-white disabled:opacity-50"
          >
            {busy ? "Enviando…" : "Enviar reseña"}
          </button>
          {message && (
            <p role="status" className="mt-3 text-sm">
              {message}
            </p>
          )}
          <p className="mt-3 text-xs text-[#8a7f75]">
            Las reseñas se publican después de una revisión.
          </p>
        </form>
      </div>
    </section>
  );
}
