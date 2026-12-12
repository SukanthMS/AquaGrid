import mongoose from 'mongoose';

const paymentTransactionSchema = new mongoose.Schema(
  {
    organizationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Organization',
      required: true,
    },
    transactionCode: { type: String, required: true, uppercase: true, trim: true },
    billId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'WaterBill',
      required: true,
    },
    householdId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Household',
      required: true,
    },
    amount: { type: Number, required: true, min: 0.01 },
    paymentMethod: {
      type: String,
      enum: ['CASH', 'BANK_TRANSFER', 'UPI', 'CHEQUE', 'OTHER'],
      required: true,
    },
    referenceNumber: { type: String, trim: true, default: '' },
    paidAt: { type: Date, default: Date.now },
    recordedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    notes: { type: String, trim: true, default: '' },
    isDemoData: { type: Boolean, default: false },
  },
  { timestamps: true }
);

paymentTransactionSchema.index({ organizationId: 1, transactionCode: 1 }, { unique: true });
paymentTransactionSchema.index({ organizationId: 1, billId: 1, paidAt: -1 });
paymentTransactionSchema.index({ organizationId: 1, householdId: 1, paidAt: -1 });

export const PaymentTransaction = mongoose.model('PaymentTransaction', paymentTransactionSchema);
