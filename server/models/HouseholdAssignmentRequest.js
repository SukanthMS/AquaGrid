import mongoose from 'mongoose';

const householdAssignmentRequestSchema = new mongoose.Schema(
  {
    organizationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Organization',
      required: true,
    },
    requestCode: { type: String, required: true, uppercase: true, trim: true },
    residentUserId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    buildingId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Building',
      default: null,
    },
    requestedFloor: { type: String, trim: true, default: '' },
    requestedHouseholdNumber: { type: String, trim: true, required: true },
    occupantsCount: { type: Number, min: 1, max: 100, default: 1 },
    notes: { type: String, trim: true, default: '' },
    assignedHouseholdId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Household',
      default: null,
    },
    status: {
      type: String,
      enum: ['PENDING', 'APPROVED', 'REJECTED'],
      default: 'PENDING',
    },
    rejectionReason: { type: String, trim: true, default: '' },
    reviewedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    reviewedAt: { type: Date, default: null },
    isDemoData: { type: Boolean, default: false },
  },
  { timestamps: true }
);

householdAssignmentRequestSchema.index({ organizationId: 1, requestCode: 1 }, { unique: true });
householdAssignmentRequestSchema.index({ organizationId: 1, status: 1, createdAt: -1 });
householdAssignmentRequestSchema.index({ organizationId: 1, residentUserId: 1, status: 1 });
householdAssignmentRequestSchema.index(
  { organizationId: 1, residentUserId: 1 },
  { unique: true, partialFilterExpression: { status: 'PENDING' } }
);

export const HouseholdAssignmentRequest = mongoose.model(
  'HouseholdAssignmentRequest',
  householdAssignmentRequestSchema
);
