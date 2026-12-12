import { z } from 'zod';
import { ACCOUNT_STATUSES, ORGANIZATION_TYPES, ROLE_VALUES } from '../config/constants.js';

export const createOrganizationSchema = z.object({
  name: z.string().trim().min(2).max(140),
  code: z.string().trim().min(2).max(24).toUpperCase(),
  type: z.enum(ORGANIZATION_TYPES),
  address: z.string().trim().min(3),
  city: z.string().trim().min(2),
  state: z.string().trim().min(2),
  postalCode: z.string().trim().min(3),
  contactEmail: z.string().trim().email().toLowerCase(),
  contactNumber: z.string().trim().min(5),
  location: z
    .object({
      lat: z.number().min(-90).max(90).nullable().optional(),
      lng: z.number().min(-180).max(180).nullable().optional(),
    })
    .optional(),
  adminUser: z
    .object({
      name: z.string().trim().min(2).max(120),
      email: z.string().trim().email().toLowerCase(),
      password: z
        .string()
        .min(8)
        .regex(/[A-Z]/)
        .regex(/[a-z]/)
        .regex(/[0-9]/),
      phone: z.string().trim().optional().default(''),
    })
    .optional(),
});

export const updateOrganizationSchema = z.object({
  name: z.string().trim().min(2).max(140).optional(),
  type: z.enum(ORGANIZATION_TYPES).optional(),
  address: z.string().trim().min(3).optional(),
  city: z.string().trim().min(2).optional(),
  state: z.string().trim().min(2).optional(),
  postalCode: z.string().trim().min(3).optional(),
  contactEmail: z.string().trim().email().toLowerCase().optional(),
  contactNumber: z.string().trim().min(5).optional(),
  status: z.enum(ACCOUNT_STATUSES).optional(),
  location: z
    .object({
      lat: z.number().min(-90).max(90).nullable(),
      lng: z.number().min(-180).max(180).nullable(),
    })
    .optional(),
  settings: z
    .object({
      anomalyThresholds: z
        .object({
          suddenSpikeMultiplier: z.number().min(1.1).max(10).optional(),
          nightUsageRatioThreshold: z.number().min(0.05).max(0.95).optional(),
          buildingImbalancePercent: z.number().min(1).max(80).optional(),
          unexpectedTankDropPercent: z.number().min(1).max(80).optional(),
        })
        .optional(),
    })
    .optional(),
});

export const createUserSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().email().toLowerCase(),
  password: z
    .string()
    .min(8)
    .regex(/[A-Z]/, 'Password must include uppercase letter')
    .regex(/[a-z]/, 'Password must include lowercase letter')
    .regex(/[0-9]/, 'Password must include a number'),
  phone: z.string().trim().max(30).optional().default(''),
  role: z.enum(ROLE_VALUES),
  organizationId: z.string().optional().nullable(),
  householdId: z.string().optional().nullable(),
});

export const updateUserSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  phone: z.string().trim().max(30).optional(),
  role: z.enum(ROLE_VALUES).optional(),
  status: z.enum(ACCOUNT_STATUSES).optional(),
  householdId: z.string().optional().nullable(),
});
