import mongoose from 'mongoose';
import { PAYMENT_STATUSES } from '../config/constants.js';

const waterBillSchema = new mongoose.Schema(
  {
    organizationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Organization',
      required: true,
    },
    billCode: { type: String, required: true, uppercase: true, trim: true },
    householdId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Household',
      required: true,
    },
    buildingId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Building',
      default: null,
    },
    billingPeriod: {
      // Format YYYY-MM
      type: String,
      required: true,
      match: /^\d{4}-\d{2}$/,
    },
    previousReadingM3: { type: Number, required: true, min: 0 },
    currentReadingM3: { type: Number, required: true, min: 0 },
    totalConsumptionM3: { type: Number, required: true, min: 0 },
    tariffId: { type: mongoose.Schema.Types.ObjectId, ref: 'WaterTariff', default: null },
    tariffName: { type: String, default: 'Standard' },
    ratePerM3: { type: Number, required: true, min: 0 },
    fixedCharges: { type: Number, required: true, min: 0, default: 0 },
    variableCharges: { type: Number, required: true, min: 0, default: 0 },
    otherCharges: { type: Number, min: 0, default: 0 },
    adjustments: { type: Number, min: 0, default: 0 },
    totalAmount: { type: Number, required: true, min: 0 },
    amountPaid: { type: Number, required: true, min: 0, default: 0 },
    dueDate: { type: Date, required: true },
    paymentStatus: {
      type: String,
      enum: Object.values(PAYMENT_STATUSES),
      default: PAYMENT_STATUSES.UNPAID,
    },
    generatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    notes: { type: String, default: '' },
    isDemoData: { type: Boolean, default: false },
  },
  { timestamps: true }
);

// Prevent duplicate bill generation for the same household and billing period
waterBillSchema.index({ organizationId: 1, billCode: 1 }, { unique: true });
waterBillSchema.index({ organizationId: 1, householdId: 1, billingPeriod: 1 }, { unique: true });
waterBillSchema.index({ organizationId: 1, paymentStatus: 1, billingPeriod: -1 });
waterBillSchema.index({ organizationId: 1, paymentStatus: 1, dueDate: 1 });

export const WaterBill = mongoose.model('WaterBill', waterBillSchema);
