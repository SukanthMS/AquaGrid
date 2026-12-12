import mongoose from 'mongoose';
import { TANK_TYPES } from '../config/constants.js';

const waterTankSchema = new mongoose.Schema(
  {
    organizationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Organization',
      required: true,
    },
    tankCode: { type: String, required: true, uppercase: true, trim: true },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    buildingId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Building',
      default: null,
    },
    tankType: {
      type: String,
      enum: TANK_TYPES,
      required: true,
    },
    capacityLitres: { type: Number, required: true, min: 100 },
    currentQuantityLitres: { type: Number, required: true, min: 0, default: 0 },
    minThresholdLitres: { type: Number, required: true, min: 0 },
    maxThresholdLitres: { type: Number, required: true, min: 0 },
    location: {
      lat: { type: Number, default: null },
      lng: { type: Number, default: null },
    },
    lastUpdatedAt: { type: Date, default: Date.now },
    status: {
      type: String,
      enum: ['ACTIVE', 'MAINTENANCE', 'INACTIVE'],
      default: 'ACTIVE',
    },
    isDemoData: { type: Boolean, default: false },
  },
  { timestamps: true }
);

waterTankSchema.index({ organizationId: 1, tankCode: 1 }, { unique: true });
waterTankSchema.index({ organizationId: 1, status: 1 });

waterTankSchema.pre('validate', function validateTankBounds(next) {
  if (this.currentQuantityLitres > this.capacityLitres) {
    return next(new Error('Current quantity cannot exceed tank capacity'));
  }
  if (this.minThresholdLitres > this.maxThresholdLitres) {
    return next(new Error('Minimum threshold cannot exceed maximum threshold'));
  }
  if (this.maxThresholdLitres > this.capacityLitres) {
    return next(new Error('Maximum threshold cannot exceed tank capacity'));
  }
  return next();
});

waterTankSchema.virtual('utilizationPercent').get(function getUtil() {
  if (!this.capacityLitres) return 0;
  return Number(((this.currentQuantityLitres / this.capacityLitres) * 100).toFixed(2));
});

waterTankSchema.set('toJSON', { virtuals: true });
waterTankSchema.set('toObject', { virtuals: true });

export const WaterTank = mongoose.model('WaterTank', waterTankSchema);
