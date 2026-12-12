import mongoose from 'mongoose';
import { ROLE_VALUES } from '../config/constants.js';

const auditLogSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    userName: { type: String, default: 'System' },
    role: { type: String, enum: [...ROLE_VALUES, 'SYSTEM'], default: 'SYSTEM' },
    organizationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Organization',
      default: null,
    },
    action: { type: String, required: true, trim: true },
    entityType: { type: String, required: true, trim: true },
    entityId: { type: String, default: null },
    summary: { type: String, required: true, trim: true },
    metadata: { type: mongoose.Schema.Types.Mixed, default: {} },
    ipAddress: { type: String, default: '' },
    isDemoData: { type: Boolean, default: false },
  },
  { timestamps: true }
);

auditLogSchema.index({ organizationId: 1, createdAt: -1 });
auditLogSchema.index({ userId: 1, createdAt: -1 });
auditLogSchema.index({ entityType: 1, action: 1 });

const immutableError = (next) => next(new Error('Audit logs are immutable and cannot be modified'));
auditLogSchema.pre('updateOne', immutableError);
auditLogSchema.pre('updateMany', immutableError);
auditLogSchema.pre('replaceOne', immutableError);
auditLogSchema.pre('findOneAndUpdate', immutableError);
auditLogSchema.pre('deleteOne', { document: false, query: true }, immutableError);
auditLogSchema.pre('deleteOne', { document: true, query: false }, immutableError);
auditLogSchema.pre('findOneAndDelete', immutableError);
auditLogSchema.pre('deleteMany', function guardDeleteMany(next) {
  if (this.getFilter()?.isDemoData === true) return next();
  return immutableError(next);
});

export const AuditLog = mongoose.model('AuditLog', auditLogSchema);
