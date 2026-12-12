import mongoose from 'mongoose';
import { ALERT_SEVERITIES } from '../config/constants.js';

const shortageIncidentSchema = new mongoose.Schema(
  {
    organizationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Organization',
      required: true,
    },
    incidentCode: { type: String, required: true, uppercase: true, trim: true },
    title: { type: String, required: true, trim: true },
    announcement: { type: String, required: true, trim: true },
    severity: {
      type: String,
      enum: Object.values(ALERT_SEVERITIES),
      default: ALERT_SEVERITIES.MEDIUM,
    },
    affectedBuildingIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Building' }],
    estimatedDaysRemaining: { type: Number, default: null },
    availableLitresAtTime: { type: Number, default: 0 },
    status: {
      type: String,
      enum: ['ACTIVE', 'MITIGATED', 'RESOLVED'],
      default: 'ACTIVE',
    },
    startedAt: { type: Date, default: Date.now },
    resolvedAt: { type: Date, default: null },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    resolutionNotes: { type: String, trim: true, default: '' },
    isDemoData: { type: Boolean, default: false },
  },
  { timestamps: true }
);

shortageIncidentSchema.index({ organizationId: 1, status: 1, startedAt: -1 });

export const ShortageIncident = mongoose.model('ShortageIncident', shortageIncidentSchema);
