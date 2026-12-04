import mongoose, { Schema } from "mongoose";

export const RESERVATION_STATUSES = [
  "pending",
  "confirmed",
  "present",
  "finished",
  "cancelled",
  "rejected",
  "no_show",
  "expired",
] as const;
export type ReservationStatus = (typeof RESERVATION_STATUSES)[number];

export interface IReservation extends mongoose.Document {
  code: string;
  source: "public" | "admin";
  status: ReservationStatus;
  tableId: mongoose.Types.ObjectId;
  tableSnapshot: {
    zoneName: string;
    furnitureName: string;
    furnitureCode: string;
  };
  start: Date;
  end: Date;
  people: number;
  customer: { name: string; phone: string; email?: string; notes?: string };
  pendingUntil?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const reservationSchema = new Schema<IReservation>(
  {
    code: { type: String, required: true, unique: true },
    source: { type: String, enum: ["public", "admin"], required: true },
    status: { type: String, enum: RESERVATION_STATUSES, required: true },
    tableId: {
      type: Schema.Types.ObjectId,
      ref: "Furniture",
      required: true,
      index: true,
    },
    tableSnapshot: {
      zoneName: String,
      furnitureName: String,
      furnitureCode: String,
    },
    start: { type: Date, required: true, index: true },
    end: { type: Date, required: true },
    people: { type: Number, required: true, min: 1 },
    customer: {
      name: { type: String, required: true, trim: true },
      phone: { type: String, required: true, trim: true },
      email: { type: String, trim: true },
      notes: { type: String, trim: true },
    },
    pendingUntil: Date,
  },
  { timestamps: true },
);
reservationSchema.index({ tableId: 1, start: 1, end: 1, status: 1 });

// Cada intervalo de cinco minutos pertenece a una sola reserva. Las altas,
// reasignaciones y liberaciones se ejecutan en la misma transacción.
const slotSchema = new Schema(
  {
    tableId: { type: Schema.Types.ObjectId, required: true },
    at: { type: Date, required: true },
    reservationId: { type: Schema.Types.ObjectId, required: true },
  },
  { versionKey: false },
);
slotSchema.index({ tableId: 1, at: 1 }, { unique: true });
slotSchema.index({ reservationId: 1 });
slotSchema.index({ at: 1 }, { expireAfterSeconds: 86_400 });

export const Reservation = mongoose.model<IReservation>(
  "Reservation",
  reservationSchema,
);
export const ReservationSlot = mongoose.model("ReservationSlot", slotSchema);
