import { z } from 'zod';

const normalizeEmailInput = (v) =>
  typeof v === 'string' ? v.replace(/[\u200B-\u200D\uFEFF]/g, '').trim().toLowerCase() : v;

export const registerSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(120),
  email: z.preprocess(normalizeEmailInput, z.string().email('Valid email is required')),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .max(128)
    .regex(/[A-Z]/, 'Password must include an uppercase letter')
    .regex(/[a-z]/, 'Password must include a lowercase letter')
    .regex(/[0-9]/, 'Password must include a number'),
  phone: z.string().trim().max(30).optional().default(''),
  organizationCode: z.string().trim().min(2, 'Organization code is required').toUpperCase(),
});

export const loginSchema = z.object({
  email: z.preprocess(normalizeEmailInput, z.string().email('Valid email is required')),
  password: z.string().min(1, 'Password is required'),
});

export const forgotPasswordSchema = z.object({
  email: z.string().trim().email('Valid email is required').toLowerCase(),
});

export const resetPasswordSchema = z.object({
  token: z.string().trim().min(10, 'Reset token is required'),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .max(128)
    .regex(/[A-Z]/, 'Password must include an uppercase letter')
    .regex(/[a-z]/, 'Password must include a lowercase letter')
    .regex(/[0-9]/, 'Password must include a number'),
});

export const updateProfileSchema = z.object({
  name: z.string().trim().min(2).max(120),
  phone: z.string().trim().max(30).optional().default(''),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required'),
  newPassword: z
    .string()
    .min(8, 'New password must be at least 8 characters')
    .max(128)
    .regex(/[A-Z]/, 'New password must include an uppercase letter')
    .regex(/[a-z]/, 'New password must include a lowercase letter')
    .regex(/[0-9]/, 'New password must include a number'),
});
