import mongoose, { Schema } from "mongoose";

export interface IReservationConfig extends mongoose.Document {
  enabled: boolean;
  autoConfirm: boolean;
  durationMinutes: number;
  intervalMinutes: number;
  minNoticeHours: number;
  maxAdvanceDays: number;
  maxPeople: number;
  arrivalToleranceMinutes: number;
  pendingMinutes: number;
  days: number[];
  ranges: { open: string; close: string }[];
  blockedDates: string[];
  specialDates: {
    date: string;
    closed: boolean;
    ranges: { open: string; close: string }[];
  }[];
  enabledZoneIds: mongoose.Types.ObjectId[];
  enabledTableIds: mongoose.Types.ObjectId[];
}

const configSchema = new Schema<IReservationConfig>(
  {
    enabled: { type: Boolean, default: false },
    autoConfirm: { type: Boolean, default: false },
    durationMinutes: { type: Number, default: 90 },
    intervalMinutes: { type: Number, default: 30 },
    minNoticeHours: { type: Number, default: 1 },
    maxAdvanceDays: { type: Number, default: 30 },
    maxPeople: { type: Number, default: 12 },
    arrivalToleranceMinutes: { type: Number, default: 15 },
    pendingMinutes: { type: Number, default: 30 },
    days: { type: [Number], default: [0, 1, 2, 3, 4, 5, 6] },
    ranges: { type: [{ open: String, close: String }], default: [] },
    blockedDates: { type: [String], default: [] },
    specialDates: {
      type: [
        {
          date: String,
          closed: Boolean,
          ranges: [{ open: String, close: String }],
        },
      ],
      default: [],
    },
    enabledZoneIds: { type: [Schema.Types.ObjectId], default: [] },
    enabledTableIds: { type: [Schema.Types.ObjectId], default: [] },
  },
  { timestamps: true },
);

export const ReservationConfig = mongoose.model<IReservationConfig>(
  "ReservationConfig",
  configSchema,
);
