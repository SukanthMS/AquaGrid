import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { ROLES } from '../config/constants.js';
import { User } from '../models/User.js';
import { Organization } from '../models/Organization.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { isValidObjectId } from '../utils/pagination.js';

export const extractAccessToken = (req) => {
  const authHeader = req.headers.authorization;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    const bearer = authHeader.slice(7).trim();
    if (bearer) return bearer;
  }
  if (req.cookies?.aquagrid_access_token) {
    return req.cookies.aquagrid_access_token;
  }
  return null;
};

export const authenticate = asyncHandler(async (req, _res, next) => {
  const token = extractAccessToken(req);
  if (!token) {
    throw new ApiError(401, 'Authentication required');
  }

  let decoded;
  try {
    decoded = jwt.verify(token, env.JWT_ACCESS_SECRET, {
      algorithms: ['HS256'],
      issuer: 'aquagrid-api',
      audience: 'aquagrid-client',
    });
  } catch {
    throw new ApiError(401, 'Invalid or expired access token');
  }

  const user = await User.findById(decoded.sub);
  if (!user) {
    throw new ApiError(401, 'User account not found');
  }

  if (user.status !== 'ACTIVE') {
    throw new ApiError(403, `Account is ${user.status.toLowerCase()}. Contact your administrator.`);
  }

  if (user.role !== ROLES.SUPER_ADMIN) {
    if (!user.organizationId) {
      throw new ApiError(403, 'User is not assigned to an organization');
    }
    const org = await Organization.findById(user.organizationId).select('status name');
    if (!org) {
      throw new ApiError(403, 'Organization not found');
    }
    if (org.status !== 'ACTIVE') {
      throw new ApiError(403, `Organization "${org.name}" is ${org.status.toLowerCase()}`);
    }
  }

  req.user = user;
  req.orgId = user.organizationId ? user.organizationId.toString() : null;
  next();
});

export const authorizeRoles = (...allowedRoles) => (req, _res, next) => {
  if (!req.user) {
    return next(new ApiError(401, 'Authentication required'));
  }
  if (!allowedRoles.includes(req.user.role)) {
    return next(new ApiError(403, 'You do not have permission to perform this action'));
  }
  return next();
};

/**
 * Enforces strict organization isolation:
 * - Non-SUPER_ADMIN users can ONLY access their own organizationId.
 * - Any mismatched or malformed organizationId in params, query, or body is rejected.
 * - SUPER_ADMIN can scope to a valid ?organizationId=... if provided, or operate cross-org where allowed.
 */
export const enforceOrgIsolation = (req, _res, next) => {
  if (!req.user) {
    return next(new ApiError(401, 'Authentication required'));
  }

  if (req.user.role === ROLES.SUPER_ADMIN) {
    const rawOrgId = req.query.organizationId ?? req.body?.organizationId ?? null;
    if (rawOrgId !== null && rawOrgId !== undefined && rawOrgId !== '') {
      if (!isValidObjectId(String(rawOrgId)) || typeof rawOrgId !== 'string') {
        return next(new ApiError(400, 'Invalid organizationId format'));
      }
      req.orgId = rawOrgId;
    } else {
      req.orgId = null;
    }
    return next();
  }

  const userOrgId = req.user.organizationId?.toString();
  if (!userOrgId) {
    return next(new ApiError(403, 'Organization context missing'));
  }

  const suppliedOrgIds = [
    req.params?.organizationId,
    req.query?.organizationId,
    req.body?.organizationId,
  ].filter((v) => v !== undefined && v !== null && v !== '');

  for (const supplied of suppliedOrgIds) {
    if (typeof supplied !== 'string' || supplied !== userOrgId) {
      return next(new ApiError(403, 'Cross-organization access is prohibited'));
    }
  }

  req.orgId = userOrgId;
  return next();
};

export const requireOrgContext = (req, _res, next) => {
  if (!req.orgId) {
    return next(new ApiError(400, 'organizationId is required for this operation'));
  }
  return next();
};
