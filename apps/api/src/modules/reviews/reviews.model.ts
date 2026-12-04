import mongoose, { Schema } from "mongoose";

export const REVIEW_STATUSES = [
  "pending",
  "published",
  "hidden",
  "rejected",
] as const;
export type ReviewStatus = (typeof REVIEW_STATUSES)[number];
export interface IReview extends mongoose.Document {
  name: string;
  rating: number;
  comment: string;
  status: ReviewStatus;
  response?: string;
  ipHash: string;
  ipDay: string;
  createdAt: Date;
}
const schema = new Schema<IReview>(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    rating: { type: Number, required: true, min: 1, max: 5 },
    comment: { type: String, required: true, trim: true, maxlength: 1000 },
    status: {
      type: String,
      enum: REVIEW_STATUSES,
      default: "pending",
      index: true,
    },
    response: { type: String, trim: true, maxlength: 1000 },
    ipHash: { type: String, required: true, select: false },
    ipDay: { type: String, required: true, select: false },
  },
  { timestamps: true },
);
schema.index({ status: 1, createdAt: -1 });
schema.index({ ipHash: 1, ipDay: 1 }, { unique: true });
export const Review = mongoose.model<IReview>("Review", schema);
