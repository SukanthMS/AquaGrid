import { z } from 'zod';
import { METER_TYPES } from '../config/constants.js';

export const buildingSchema = z.object({
  name: z.string().trim().min(1).max(120),
  code: z.string().trim().min(1).max(24).toUpperCase(),
  totalFloors: z.number().int().min(1).max(200),
  floors: z.array(z.string().trim()).optional(),
  address: z.string().trim().optional().default(''),
  location: z
    .object({
      lat: z.number().min(-90).max(90).nullable().optional(),
      lng: z.number().min(-180).max(180).nullable().optional(),
    })
    .optional(),
  status: z.enum(['ACTIVE', 'INACTIVE']).optional(),
});

export const householdSchema = z.object({
  buildingId: z.string().min(1),
  householdNumber: z.string().trim().min(1).max(40),
  floor: z.string().trim().min(1).max(40),
  residentUserId: z.string().optional().nullable(),
  occupantsCount: z.number().int().min(1).max(100).default(1),
  connectionType: z.enum(['RESIDENTIAL', 'COMMERCIAL', 'COMMON', 'INDUSTRIAL']).default('RESIDENTIAL'),
  status: z.enum(['ACTIVE', 'INACTIVE']).optional(),
});

export const waterMeterSchema = z.object({
  meterCode: z.string().trim().min(2).max(40).toUpperCase(),
  serialNumber: z.string().trim().min(2).max(60),
  meterType: z.enum(METER_TYPES),
  buildingId: z.string().optional().nullable(),
  householdId: z.string().optional().nullable(),
  installationDate: z.string().or(z.date()).optional(),
  locationDescription: z.string().trim().optional().default(''),
  initialReading: z.number().min(0).default(0),
  unit: z.enum(['M3', 'LITRES']).default('M3'),
  status: z.enum(['ACTIVE', 'INACTIVE', 'FAULTY']).optional(),
});

export const meterReplacementSchema = z.object({
  newSerialNumber: z.string().trim().min(2).max(60),
  finalOldReadingM3: z.number().min(0),
  initialNewReadingM3: z.number().min(0).default(0),
  reason: z.string().trim().min(3),
});

export const meterReadingSchema = z.object({
  meterId: z.string().min(1),
  readingValue: z.number().min(0),
  unit: z.enum(['M3', 'LITRES']).default('M3'),
  recordedAt: z.string().or(z.date()).optional(),
  isCorrection: z.boolean().optional().default(false),
  correctionReason: z.string().trim().optional().default(''),
  notes: z.string().trim().optional().default(''),
});

export const assignResidentSchema = z.object({
  residentUserId: z.string().min(1, 'Resident user ID is required'),
  allowReassign: z.boolean().optional().default(false),
  reason: z.string().trim().max(240).optional().default(''),
});

export const removeResidentSchema = z.object({
  reason: z.string().trim().max(240).optional().default(''),
});

export const assignmentRequestSchema = z.object({
  buildingId: z.string().optional().nullable(),
  requestedFloor: z.string().trim().max(40).optional().default(''),
  requestedHouseholdNumber: z.string().trim().min(1, 'Household / Unit number is required').max(40),
  occupantsCount: z.coerce.number().int().min(1).max(100).default(1),
  notes: z.string().trim().max(300).optional().default(''),
});

export const reviewAssignmentRequestSchema = z.object({
  status: z.enum(['APPROVED', 'REJECTED']),
  householdId: z.string().optional().nullable(),
  rejectionReason: z.string().trim().max(240).optional().default(''),
});
