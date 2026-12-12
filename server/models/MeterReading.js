import mongoose from 'mongoose';
import { READING_SOURCES } from '../config/constants.js';

const meterReadingSchema = new mongoose.Schema(
  {
    organizationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Organization',
      required: true,
    },
    meterId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'WaterMeter',
      required: true,
    },
    buildingId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Building',
      default: null,
    },
    householdId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Household',
      default: null,
    },
    previousReadingM3: { type: Number, required: true, min: 0 },
    readingValueM3: { type: Number, required: true, min: 0 },
    consumptionM3: { type: Number, required: true, min: 0 },
    enteredValue: { type: Number, required: true, min: 0 },
    enteredUnit: { type: String, enum: ['M3', 'LITRES'], default: 'M3' },
    recordedAt: { type: Date, required: true, default: Date.now },
    source: {
      type: String,
      enum: Object.values(READING_SOURCES),
      required: true,
      default: READING_SOURCES.MANUAL,
    },
    isCorrection: { type: Boolean, default: false },
    correctionReason: { type: String, default: '' },
    isFlaggedHigh: { type: Boolean, default: false },
    flagReason: { type: String, default: '' },
    recordedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    replacementEpoch: { type: Number, default: 0 },
    meterSerialNumber: { type: String, default: null },
    notes: { type: String, trim: true, default: '' },
    isDemoData: { type: Boolean, default: false },
  },
  { timestamps: true }
);

meterReadingSchema.index({ organizationId: 1, meterId: 1, recordedAt: 1 }, { unique: true });
meterReadingSchema.index({ organizationId: 1, recordedAt: -1 });
meterReadingSchema.index({ organizationId: 1, householdId: 1, recordedAt: -1 });
meterReadingSchema.index({ organizationId: 1, buildingId: 1, recordedAt: -1 });
meterReadingSchema.index({ organizationId: 1, meterId: 1, replacementEpoch: 1, recordedAt: -1 });
meterReadingSchema.index({ organizationId: 1, source: 1 });

export const MeterReading = mongoose.model('MeterReading', meterReadingSchema);
