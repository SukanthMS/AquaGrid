import mongoose from 'mongoose';
import { TANKER_STATUSES } from '../config/constants.js';

const tankerRequestSchema = new mongoose.Schema(
  {
    organizationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Organization',
      required: true,
    },
    requestCode: { type: String, required: true, uppercase: true, trim: true },
    requestedByUserId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    householdId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Household',
      default: null,
    },
    buildingId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Building',
      default: null,
    },
    requiredLitres: { type: Number, required: true, min: 500 },
    deliveredLitres: { type: Number, min: 0, default: 0 },
    reason: { type: String, required: true, trim: true },
    requestedDate: { type: Date, required: true },
    scheduledDeliveryDate: { type: Date, default: null },
    deliveryAddress: { type: String, required: true, trim: true },
    location: {
      lat: { type: Number, default: null },
      lng: { type: Number, default: null },
    },
    tankerDetails: {
      vendorName: { type: String, default: '' },
      vehicleNumber: { type: String, default: '' },
      driverName: { type: String, default: '' },
      driverPhone: { type: String, default: '' },
    },
    status: {
      type: String,
      enum: Object.values(TANKER_STATUSES),
      default: TANKER_STATUSES.PENDING,
    },
    rejectionReason: { type: String, trim: true, default: '' },
    reviewedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    deliveredAt: { type: Date, default: null },
    isDemoData: { type: Boolean, default: false },
  },
  { timestamps: true }
);

tankerRequestSchema.index({ organizationId: 1, requestCode: 1 }, { unique: true });
tankerRequestSchema.index({ organizationId: 1, status: 1, requestedDate: -1 });

export const TankerRequest = mongoose.model('TankerRequest', tankerRequestSchema);
