import mongoose from 'mongoose';
import { METER_TYPES } from '../config/constants.js';

const replacementEntrySchema = new mongoose.Schema(
  {
    oldSerialNumber: { type: String, required: true },
    newSerialNumber: { type: String, required: true },
    finalOldReadingM3: { type: Number, required: true },
    initialNewReadingM3: { type: Number, required: true, default: 0 },
    reason: { type: String, required: true },
    replacedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    replacedAt: { type: Date, default: Date.now },
  },
  { _id: true }
);

const waterMeterSchema = new mongoose.Schema(
  {
    organizationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Organization',
      required: true,
    },
    meterCode: { type: String, required: true, uppercase: true, trim: true },
    serialNumber: { type: String, required: true, trim: true },
    meterType: {
      type: String,
      enum: METER_TYPES,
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
    installationDate: { type: Date, default: Date.now },
    locationDescription: { type: String, trim: true, default: '' },
    initialReadingM3: { type: Number, required: true, min: 0, default: 0 },
    currentReadingM3: { type: Number, required: true, min: 0, default: 0 },
    unit: {
      type: String,
      enum: ['M3', 'LITRES'],
      default: 'M3',
    },
    status: {
      type: String,
      enum: ['ACTIVE', 'INACTIVE', 'FAULTY'],
      default: 'ACTIVE',
    },
    lastReadingAt: { type: Date, default: null },
    replacementEpoch: { type: Number, default: 0 },
    replacementHistory: [replacementEntrySchema],
    isDemoData: { type: Boolean, default: false },
  },
  { timestamps: true }
);

waterMeterSchema.index({ organizationId: 1, meterCode: 1 }, { unique: true });
waterMeterSchema.index({ organizationId: 1, serialNumber: 1 }, { unique: true });
waterMeterSchema.index({ organizationId: 1, householdId: 1, status: 1 });
waterMeterSchema.index({ organizationId: 1, buildingId: 1, meterType: 1 });
waterMeterSchema.index(
  { organizationId: 1, householdId: 1, meterType: 1 },
  {
    unique: true,
    partialFilterExpression: {
      meterType: 'HOUSEHOLD',
      status: 'ACTIVE',
      householdId: { $type: 'objectId' },
    },
  }
);

export const WaterMeter = mongoose.model('WaterMeter', waterMeterSchema);
