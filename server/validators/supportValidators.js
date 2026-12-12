import { z } from 'zod';
import { COMPLAINT_CATEGORIES, COMPLAINT_STATUSES } from '../config/constants.js';

export const complaintCreateSchema = z.object({
  category: z.enum(COMPLAINT_CATEGORIES),
  description: z.string().trim().min(5, 'Description must be at least 5 characters'),
  locationDescription: z.string().trim().min(2, 'Location is required'),
  buildingId: z.string().optional().nullable(),
  householdId: z.string().optional().nullable(),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']).default('MEDIUM'),
  lat: z.coerce.number().min(-90).max(90).optional().nullable(),
  lng: z.coerce.number().min(-180).max(180).optional().nullable(),
});

export const complaintUpdateSchema = z.object({
  status: z.enum(Object.values(COMPLAINT_STATUSES)).optional(),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']).optional(),
  assignedStaffId: z.string().optional().nullable(),
  resolutionNotes: z.string().trim().optional(),
});

export const tariffSchema = z.object({
  name: z.string().trim().min(2).max(100),
  buildingId: z.string().optional().nullable(),
  connectionType: z.enum(['ALL', 'RESIDENTIAL', 'COMMERCIAL', 'COMMON', 'INDUSTRIAL']).default('ALL'),
  fixedCharge: z.coerce.number().min(0).default(0),
  ratePerM3: z.coerce.number().min(0),
  isActive: z.boolean().optional().default(true),
});

export const billGenerateSchema = z.object({
  billingPeriod: z.string().regex(/^\d{4}-\d{2}$/, 'Billing period must be YYYY-MM'),
  householdId: z.string().optional().nullable(),
  dueDate: z.string().or(z.date()),
  otherCharges: z.coerce.number().min(0).optional().default(0),
  adjustments: z.coerce.number().min(0).optional().default(0),
  notes: z.string().trim().optional().default(''),
});

export const paymentCreateSchema = z.object({
  billId: z.string().min(1),
  amount: z.coerce.number().min(0.01),
  paymentMethod: z.enum(['CASH', 'BANK_TRANSFER', 'UPI', 'CHEQUE', 'OTHER']),
  referenceNumber: z.string().trim().optional().default(''),
  notes: z.string().trim().optional().default(''),
});
