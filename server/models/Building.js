import mongoose from 'mongoose';

const buildingSchema = new mongoose.Schema(
  {
    organizationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Organization',
      required: true,
    },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    code: { type: String, required: true, uppercase: true, trim: true },
    totalFloors: { type: Number, required: true, min: 1, max: 200 },
    floors: [{ type: String, trim: true }],
    address: { type: String, trim: true, default: '' },
    location: {
      lat: { type: Number, default: null },
      lng: { type: Number, default: null },
    },
    status: {
      type: String,
      enum: ['ACTIVE', 'INACTIVE'],
      default: 'ACTIVE',
    },
    isDemoData: { type: Boolean, default: false },
  },
  { timestamps: true }
);

buildingSchema.index({ organizationId: 1, code: 1 }, { unique: true });
buildingSchema.index({ organizationId: 1, status: 1 });

export const Building = mongoose.model('Building', buildingSchema);
