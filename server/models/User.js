import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { ACCOUNT_STATUSES, ROLE_VALUES, ROLES } from '../config/constants.js';

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    passwordHash: {
      type: String,
      required: true,
      select: false,
    },
    phone: {
      type: String,
      trim: true,
      default: '',
    },
    role: {
      type: String,
      enum: ROLE_VALUES,
      required: true,
      default: ROLES.RESIDENT,
    },
    organizationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Organization',
      default: null,
      validate: {
        validator(val) {
          if (this.role === ROLES.SUPER_ADMIN) return !val;
          return Boolean(val);
        },
        message: 'organizationId is required for non-super-admin users and disallowed for super-admin',
      },
    },
    householdId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Household',
      default: null,
    },
    assignmentStatus: {
      type: String,
      enum: ['UNASSIGNED', 'PENDING_APPROVAL', 'ASSIGNED'],
      default: 'UNASSIGNED',
    },
    status: {
      type: String,
      enum: ACCOUNT_STATUSES,
      default: 'ACTIVE',
    },
    refreshTokenHash: {
      type: String,
      select: false,
      default: null,
    },
    passwordResetToken: {
      type: String,
      select: false,
      default: null,
    },
    passwordResetExpires: {
      type: Date,
      select: false,
      default: null,
    },
    lastLoginAt: {
      type: Date,
      default: null,
    },
    isDemoData: { type: Boolean, default: false },
  },
  { timestamps: true }
);

userSchema.index({ organizationId: 1, role: 1, status: 1 });
userSchema.index({ organizationId: 1, email: 1 });
userSchema.index({ householdId: 1 });
userSchema.index({ passwordResetToken: 1 }, { sparse: true });

userSchema.pre('save', async function hashPassword(next) {
  if (!this.isModified('passwordHash')) return next();
  this.passwordHash = await bcrypt.hash(this.passwordHash, 12);
  return next();
});

userSchema.methods.comparePassword = async function comparePassword(plainPassword) {
  return bcrypt.compare(plainPassword, this.passwordHash);
};

userSchema.methods.toSafeJSON = function toSafeJSON() {
  const obj = this.toObject();
  delete obj.passwordHash;
  delete obj.refreshTokenHash;
  delete obj.passwordResetToken;
  delete obj.passwordResetExpires;
  return obj;
};

export const User = mongoose.model('User', userSchema);
