import mongoose from 'mongoose';
import { DISTRIBUTION_STATUSES } from '../config/constants.js';

const waterDistributionSchema = new mongoose.Schema(
  {
    organizationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Organization',
      required: true,
    },
    distributionCode: { type: String, required: true, uppercase: true, trim: true },
    sourceTankId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'WaterTank',
      required: true,
    },
    destinationBuildingId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Building',
      default: null,
    },
    destinationHouseholdId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Household',
      default: null,
    },
    allocatedLitres: { type: Number, required: true, min: 1 },
    distributedLitres: { type: Number, min: 0, default: 0 },
    distributionDate: { type: Date, required: true },
    responsibleStaffId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    status: {
      type: String,
      enum: Object.values(DISTRIBUTION_STATUSES),
      default: DISTRIBUTION_STATUSES.PLANNED,
    },
    cancellationReason: { type: String, trim: true, default: '' },
    notes: { type: String, trim: true, default: '' },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    isDemoData: { type: Boolean, default: false },
  },
  { timestamps: true }
);

waterDistributionSchema.index({ organizationId: 1, distributionCode: 1 }, { unique: true });
waterDistributionSchema.index({ organizationId: 1, status: 1, distributionDate: -1 });

export const WaterDistribution = mongoose.model('WaterDistribution', waterDistributionSchema);
