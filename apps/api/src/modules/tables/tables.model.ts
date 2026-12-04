import mongoose, { Schema } from 'mongoose';

export interface IZone extends mongoose.Document {
  name: string;
  order: number;
}

export interface IFurniture extends mongoose.Document {
  zoneId: mongoose.Types.ObjectId;
  kind: 'table' | 'chair' | 'bar';
  code: string;
  name: string;
  capacity: number;
  shape: 'square' | 'rectangle' | 'circle';
  unavailable: boolean;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
}

const zoneSchema = new Schema<IZone>(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    order: { type: Number, default: 0 },
  },
  { timestamps: true },
);

const furnitureSchema = new Schema<IFurniture>(
  {
    zoneId: {
      type: Schema.Types.ObjectId,
      ref: 'TableZone',
      required: true,
      index: true,
    },
    kind: { type: String, enum: ['table', 'chair', 'bar'], required: true },
    code: { type: String, required: true, trim: true, maxlength: 32 },
    name: { type: String, required: true, trim: true, maxlength: 80 },
    capacity: { type: Number, default: 1, min: 0 },
    shape: {
      type: String,
      enum: ['square', 'rectangle', 'circle'],
      default: 'square',
    },
    unavailable: { type: Boolean, default: false },
    x: { type: Number, default: 100 },
    y: { type: Number, default: 100 },
    width: { type: Number, default: 100, min: 24 },
    height: { type: Number, default: 100, min: 24 },
    rotation: { type: Number, default: 0 },
  },
  { timestamps: true },
);

furnitureSchema.index({ zoneId: 1, code: 1 }, { unique: true });

export const TableZone = mongoose.model<IZone>('TableZone', zoneSchema);
export const Furniture = mongoose.model<IFurniture>(
  'Furniture',
  furnitureSchema,
);
