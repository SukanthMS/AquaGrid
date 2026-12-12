import mongoose from 'mongoose';

const assignmentHistorySchema = new mongoose.Schema(
  {
    residentUserId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    residentName: { type: String, default: '' },
    residentEmail: { type: String, default: '' },
    action: {
      type: String,
      enum: ['ASSIGNED', 'REASSIGNED_IN', 'REASSIGNED_OUT', 'REMOVED'],
      required: true,
    },
    performedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    reason: { type: String, trim: true, default: '' },
    occurredAt: { type: Date, default: Date.now },
  },
  { _id: true }
);

const householdSchema = new mongoose.Schema(
  {
    organizationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Organization',
      required: true,
    },
    buildingId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Building',
      required: true,
    },
    householdNumber: { type: String, required: true, trim: true },
    floor: { type: String, required: true, trim: true },
    residentUserId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    occupantsCount: { type: Number, required: true, min: 1, max: 100, default: 1 },
    connectionType: {
      type: String,
      enum: ['RESIDENTIAL', 'COMMERCIAL', 'COMMON', 'INDUSTRIAL'],
      default: 'RESIDENTIAL',
    },
    status: {
      type: String,
      enum: ['ACTIVE', 'INACTIVE'],
      default: 'ACTIVE',
    },
    assignmentHistory: [assignmentHistorySchema],
    isDemoData: { type: Boolean, default: false },
  },
  { timestamps: true }
);

householdSchema.index(
  { organizationId: 1, buildingId: 1, householdNumber: 1 },
  { unique: true }
);
householdSchema.index(
  { organizationId: 1, residentUserId: 1 },
  { unique: true, partialFilterExpression: { residentUserId: { $type: 'objectId' } } }
);
householdSchema.index({ organizationId: 1, floor: 1 });

export const Household = mongoose.model('Household', householdSchema);
