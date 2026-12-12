import { z } from 'zod';
import { DISTRIBUTION_STATUSES, TANKER_STATUSES, TANK_TYPES } from '../config/constants.js';

export const waterTankSchema = z.object({
  tankCode: z.string().trim().min(2).max(40).toUpperCase(),
  name: z.string().trim().min(2).max(120),
  buildingId: z.string().optional().nullable(),
  tankType: z.enum(TANK_TYPES),
  capacityLitres: z.number().min(100),
  currentQuantityLitres: z.number().min(0).default(0),
  minThresholdLitres: z.number().min(0),
  maxThresholdLitres: z.number().min(0),
  location: z
    .object({
      lat: z.number().min(-90).max(90).nullable().optional(),
      lng: z.number().min(-180).max(180).nullable().optional(),
    })
    .optional(),
  status: z.enum(['ACTIVE', 'MAINTENANCE', 'INACTIVE']).optional(),
});

export const tankAdjustmentSchema = z.object({
  changeType: z.enum(['INFLOW', 'OUTFLOW', 'MANUAL_SET']),
  quantityLitres: z.number().min(0),
  notes: z.string().trim().optional().default(''),
});

export const distributionCreateSchema = z.object({
  sourceTankId: z.string().min(1),
  destinationBuildingId: z.string().optional().nullable(),
  destinationHouseholdId: z.string().optional().nullable(),
  allocatedLitres: z.number().min(1),
  distributionDate: z.string().or(z.date()),
  responsibleStaffId: z.string().optional().nullable(),
  notes: z.string().trim().optional().default(''),
});

export const distributionStatusSchema = z.object({
  status: z.enum(Object.values(DISTRIBUTION_STATUSES)),
  distributedLitres: z.number().min(0).optional(),
  cancellationReason: z.string().trim().optional().default(''),
  notes: z.string().trim().optional(),
});

export const tankerCreateSchema = z.object({
  householdId: z.string().optional().nullable(),
  buildingId: z.string().optional().nullable(),
  requiredLitres: z.number().min(500),
  reason: z.string().trim().min(3),
  requestedDate: z.string().or(z.date()),
  deliveryAddress: z.string().trim().min(3),
  location: z
    .object({
      lat: z.number().min(-90).max(90).nullable().optional(),
      lng: z.number().min(-180).max(180).nullable().optional(),
    })
    .optional(),
});

export const tankerUpdateSchema = z.object({
  status: z.enum(Object.values(TANKER_STATUSES)),
  rejectionReason: z.string().trim().optional().default(''),
  scheduledDeliveryDate: z.string().or(z.date()).optional().nullable(),
  deliveredLitres: z.number().min(0).optional(),
  tankerDetails: z
    .object({
      vendorName: z.string().trim().optional().default(''),
      vehicleNumber: z.string().trim().optional().default(''),
      driverName: z.string().trim().optional().default(''),
      driverPhone: z.string().trim().optional().default(''),
    })
    .optional(),
});

export const shortageCreateSchema = z.object({
  title: z.string().trim().min(3).max(160),
  announcement: z.string().trim().min(5),
  severity: z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']).default('MEDIUM'),
  affectedBuildingIds: z.array(z.string()).optional().default([]),
  notifyResidents: z.boolean().optional().default(true),
});
