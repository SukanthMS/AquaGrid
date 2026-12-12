import mongoose from 'mongoose';
import { ACCOUNT_STATUSES, ORGANIZATION_TYPES } from '../config/constants.js';

const organizationSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 140,
    },
    code: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
      trim: true,
    },
    type: {
      type: String,
      enum: ORGANIZATION_TYPES,
      required: true,
    },
    address: { type: String, required: true, trim: true },
    city: { type: String, required: true, trim: true },
    state: { type: String, required: true, trim: true },
    postalCode: { type: String, required: true, trim: true },
    contactEmail: { type: String, required: true, lowercase: true, trim: true },
    contactNumber: { type: String, required: true, trim: true },
    adminUserId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    registrationDate: {
      type: Date,
      default: Date.now,
    },
    status: {
      type: String,
      enum: ACCOUNT_STATUSES,
      default: 'ACTIVE',
    },
    location: {
      lat: { type: Number, default: null },
      lng: { type: Number, default: null },
    },
    settings: {
      anomalyThresholds: {
        suddenSpikeMultiplier: { type: Number, default: 2.0 },
        nightUsageRatioThreshold: { type: Number, default: 0.4 },
        buildingImbalancePercent: { type: Number, default: 15 },
        unexpectedTankDropPercent: { type: Number, default: 12 },
      },
      simulation: {
        enabled: { type: Boolean, default: false },
        paused: { type: Boolean, default: false },
        intervalSeconds: { type: Number, default: 30 },
        abnormalScenarioProbability: { type: Number, default: 0.15 },
      },
    },
    isDemoData: { type: Boolean, default: false },
  },
  { timestamps: true }
);

organizationSchema.index({ status: 1, type: 1 });
organizationSchema.index({ name: 'text', city: 'text', code: 'text' });

export const Organization = mongoose.model('Organization', organizationSchema);
