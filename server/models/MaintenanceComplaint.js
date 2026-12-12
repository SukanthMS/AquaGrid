import mongoose from 'mongoose';
import { COMPLAINT_CATEGORIES, COMPLAINT_STATUSES } from '../config/constants.js';

const commentSchema = new mongoose.Schema(
  {
    authorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    authorName: { type: String, required: true },
    authorRole: { type: String, required: true },
    text: { type: String, required: true, trim: true },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: true }
);

const maintenanceComplaintSchema = new mongoose.Schema(
  {
    organizationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Organization',
      required: true,
    },
    complaintCode: { type: String, required: true, uppercase: true, trim: true },
    reporterUserId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    buildingId: { type: mongoose.Schema.Types.ObjectId, ref: 'Building', default: null },
    householdId: { type: mongoose.Schema.Types.ObjectId, ref: 'Household', default: null },
    category: {
      type: String,
      enum: COMPLAINT_CATEGORIES,
      required: true,
    },
    description: { type: String, required: true, trim: true },
    locationDescription: { type: String, required: true, trim: true },
    location: {
      lat: { type: Number, default: null },
      lng: { type: Number, default: null },
    },
    photos: [{ type: String }],
    priority: {
      type: String,
      enum: ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'],
      default: 'MEDIUM',
    },
    assignedStaffId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    status: {
      type: String,
      enum: Object.values(COMPLAINT_STATUSES),
      default: COMPLAINT_STATUSES.SUBMITTED,
    },
    resolutionNotes: { type: String, trim: true, default: '' },
    resolvedAt: { type: Date, default: null },
    closedAt: { type: Date, default: null },
    comments: [commentSchema],
    isDemoData: { type: Boolean, default: false },
  },
  { timestamps: true }
);

maintenanceComplaintSchema.index({ organizationId: 1, complaintCode: 1 }, { unique: true });
maintenanceComplaintSchema.index({ organizationId: 1, status: 1, priority: 1, createdAt: -1 });
maintenanceComplaintSchema.index({ organizationId: 1, assignedStaffId: 1, status: 1 });

export const MaintenanceComplaint = mongoose.model(
  'MaintenanceComplaint',
  maintenanceComplaintSchema
);
