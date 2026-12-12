import mongoose from 'mongoose';

const maintenanceTaskSchema = new mongoose.Schema(
  {
    organizationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Organization',
      required: true,
    },
    taskCode: { type: String, required: true, uppercase: true, trim: true },
    complaintId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'MaintenanceComplaint',
      required: true,
    },
    assignedStaffId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    assignedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    inspectionNotes: { type: String, trim: true, default: '' },
    repairDetails: { type: String, trim: true, default: '' },
    completionReport: { type: String, trim: true, default: '' },
    completionPhotos: [{ type: String }],
    status: {
      type: String,
      enum: ['ASSIGNED', 'IN_PROGRESS', 'COMPLETED'],
      default: 'ASSIGNED',
    },
    startedAt: { type: Date, default: null },
    completedAt: { type: Date, default: null },
    isDemoData: { type: Boolean, default: false },
  },
  { timestamps: true }
);

maintenanceTaskSchema.index({ organizationId: 1, assignedStaffId: 1, status: 1 });

export const MaintenanceTask = mongoose.model('MaintenanceTask', maintenanceTaskSchema);
