import mongoose from 'mongoose';

const waterTariffSchema = new mongoose.Schema(
  {
    organizationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Organization',
      required: true,
    },
    name: { type: String, required: true, trim: true },
    buildingId: { type: mongoose.Schema.Types.ObjectId, ref: 'Building', default: null },
    connectionType: {
      type: String,
      enum: ['ALL', 'RESIDENTIAL', 'COMMERCIAL', 'COMMON', 'INDUSTRIAL'],
      default: 'ALL',
    },
    fixedCharge: { type: Number, required: true, min: 0, default: 0 },
    ratePerM3: { type: Number, required: true, min: 0 },
    effectiveFrom: { type: Date, default: Date.now },
    isActive: { type: Boolean, default: true },
    isDemoData: { type: Boolean, default: false },
  },
  { timestamps: true }
);

waterTariffSchema.index({ organizationId: 1, isActive: 1, buildingId: 1, connectionType: 1 });

export const WaterTariff = mongoose.model('WaterTariff', waterTariffSchema);
