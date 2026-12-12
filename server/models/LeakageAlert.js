import mongoose from 'mongoose';
import { ALERT_CATEGORIES, ALERT_SEVERITIES, ALERT_STATUSES } from '../config/constants.js';

const leakageAlertSchema = new mongoose.Schema(
  {
    organizationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Organization',
      required: true,
    },
    alertCode: { type: String, required: true, uppercase: true, trim: true },
    category: {
      type: String,
      enum: ALERT_CATEGORIES,
      required: true,
    },
    buildingId: { type: mongoose.Schema.Types.ObjectId, ref: 'Building', default: null },
    householdId: { type: mongoose.Schema.Types.ObjectId, ref: 'Household', default: null },
    meterId: { type: mongoose.Schema.Types.ObjectId, ref: 'WaterMeter', default: null },
    tankId: { type: mongoose.Schema.Types.ObjectId, ref: 'WaterTank', default: null },
    detectedValue: { type: Number, required: true },
    expectedValue: { type: Number, required: true },
    unit: { type: String, default: 'm³' },
    severity: {
      type: String,
      enum: Object.values(ALERT_SEVERITIES),
      required: true,
    },
    detectedAt: { type: Date, default: Date.now },
    explanation: { type: String, required: true },
    recommendedAction: { type: String, required: true },
    status: {
      type: String,
      enum: Object.values(ALERT_STATUSES),
      default: ALERT_STATUSES.NEW,
    },
    acknowledgedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    acknowledgedAt: { type: Date, default: null },
    resolutionNotes: { type: String, default: '' },
    source: { type: String, enum: ['ACTUAL', 'SIMULATED'], default: 'ACTUAL' },
    isDemoData: { type: Boolean, default: false },
  },
  { timestamps: true }
);

leakageAlertSchema.index({ organizationId: 1, alertCode: 1 }, { unique: true });
leakageAlertSchema.index({ organizationId: 1, status: 1, severity: 1, detectedAt: -1 });
leakageAlertSchema.index({ organizationId: 1, category: 1 });
leakageAlertSchema.index({ organizationId: 1, tankId: 1, category: 1, status: 1 });
leakageAlertSchema.index({ organizationId: 1, meterId: 1, category: 1 });

export const LeakageAlert = mongoose.model('LeakageAlert', leakageAlertSchema);
