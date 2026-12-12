import mongoose from 'mongoose';

const tankReadingSchema = new mongoose.Schema(
  {
    organizationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Organization',
      required: true,
    },
    tankId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'WaterTank',
      required: true,
    },
    changeType: {
      type: String,
      enum: ['INFLOW', 'OUTFLOW', 'MANUAL_SET', 'SIMULATED_UPDATE'],
      required: true,
    },
    previousQuantityLitres: { type: Number, required: true, min: 0 },
    deltaLitres: { type: Number, required: true },
    newQuantityLitres: { type: Number, required: true, min: 0 },
    source: {
      type: String,
      enum: ['MANUAL', 'SIMULATED', 'DISTRIBUTION'],
      default: 'MANUAL',
    },
    recordedAt: { type: Date, default: Date.now },
    recordedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    notes: { type: String, trim: true, default: '' },
    isDemoData: { type: Boolean, default: false },
  },
  { timestamps: true }
);

tankReadingSchema.index({ organizationId: 1, tankId: 1, recordedAt: -1 });

export const TankReading = mongoose.model('TankReading', tankReadingSchema);
