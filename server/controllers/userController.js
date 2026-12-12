import { ROLES } from '../config/constants.js';
import { Household } from '../models/Household.js';
import { Organization } from '../models/Organization.js';
import { User } from '../models/User.js';
import { ApiError } from '../utils/ApiError.js';
import { sendSuccess } from '../utils/ApiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import {
  buildPaginationMeta,
  ensureString,
  escapeRegex,
  isValidObjectId,
  parsePagination,
} from '../utils/pagination.js';
import { recordAudit } from '../services/auditService.js';
import {
  assignResidentToHousehold,
  removeResidentFromHousehold,
} from '../services/householdAssignmentService.js';
import { disconnectUserSockets } from '../sockets/socketServer.js';

export const listUsers = asyncHandler(async (req, res) => {
  const { page, limit, skip, sort } = parsePagination(req.query, ['name', 'email', 'role', 'status', 'lastLoginAt']);
  const filter = {};

  if (req.user.role === ROLES.SUPER_ADMIN) {
    const orgId = ensureString(req.query.organizationId);
    if (orgId) {
      if (!isValidObjectId(orgId)) throw new ApiError(400, 'Invalid organizationId');
      filter.organizationId = orgId;
    }
  } else {
    filter.organizationId = req.orgId;
    filter.role = { $ne: ROLES.SUPER_ADMIN };
  }

  const role = ensureString(req.query.role);
  if (role) {
    if (req.user.role !== ROLES.SUPER_ADMIN && role === ROLES.SUPER_ADMIN) {
      throw new ApiError(403, 'Forbidden role filter');
    }
    filter.role = role;
  }

  const status = ensureString(req.query.status);
  if (status) filter.status = status;

  const search = escapeRegex(req.query.search);
  if (search) {
    filter.$or = [
      { name: { $regex: search, $options: 'i' } },
      { email: { $regex: search, $options: 'i' } },
      { phone: { $regex: search, $options: 'i' } },
    ];
  }

  const [users, total] = await Promise.all([
    User.find(filter)
      .populate('organizationId', 'name code type')
      .populate('householdId', 'householdNumber floor')
      .sort(sort)
      .skip(skip)
      .limit(limit),
    User.countDocuments(filter),
  ]);

  return sendSuccess(res, {
    message: 'Users fetched successfully',
    data: users.map((u) => u.toSafeJSON()),
    meta: buildPaginationMeta({ total, page, limit }),
  });
});

export const createUser = asyncHandler(async (req, res) => {
  const { name, email, password, phone, role, organizationId, householdId } = req.body;

  if (req.user.role !== ROLES.SUPER_ADMIN) {
    if (role === ROLES.SUPER_ADMIN) {
      throw new ApiError(403, 'Only Super Admin can create Super Admin accounts');
    }
    if (role === ROLES.ORG_ADMIN) {
      throw new ApiError(403, 'Only Super Admin can create Organization Admin accounts');
    }
  }

  const targetOrgId =
    req.user.role === ROLES.SUPER_ADMIN ? organizationId || null : req.orgId;

  if (role !== ROLES.SUPER_ADMIN && !targetOrgId) {
    throw new ApiError(400, 'organizationId is required for organization users');
  }

  if (targetOrgId) {
    if (!isValidObjectId(String(targetOrgId))) {
      throw new ApiError(400, 'Invalid organizationId format');
    }
    const orgExists = await Organization.exists({ _id: targetOrgId });
    if (!orgExists) {
      throw new ApiError(404, 'Organization not found');
    }
  }

  if (householdId) {
    if (role !== ROLES.RESIDENT) {
      throw new ApiError(400, 'Only RESIDENT accounts can be assigned to a household');
    }
    const hh = await Household.findOne({ _id: householdId, organizationId: targetOrgId });
    if (!hh) {
      throw new ApiError(404, 'Household not found in the target organization');
    }
    if (hh.residentUserId) {
      throw new ApiError(409, `Household ${hh.householdNumber} is already assigned to another resident`);
    }
  }

  const existing = await User.findOne({ email });
  if (existing) {
    throw new ApiError(409, 'Email is already registered');
  }

  const user = await User.create({
    name,
    email,
    passwordHash: password,
    phone,
    role,
    organizationId: role === ROLES.SUPER_ADMIN ? null : targetOrgId,
    householdId: null,
    assignmentStatus: 'UNASSIGNED',
    status: 'ACTIVE',
  });

  if (householdId && role === ROLES.RESIDENT) {
    await assignResidentToHousehold({
      organizationId: targetOrgId,
      householdId,
      residentUserId: user._id,
      performedBy: req.user,
      allowReassign: false,
      reason: 'Assigned during account creation',
      req,
    });
  }

  if (role === ROLES.ORG_ADMIN && targetOrgId) {
    await Organization.findByIdAndUpdate(targetOrgId, { adminUserId: user._id });
  }

  await recordAudit({
    req,
    organizationId: user.organizationId,
    action: 'USER_CREATE',
    entityType: 'User',
    entityId: user._id,
    summary: `Created ${role} account for ${user.email}`,
  });

  const populated = await User.findById(user._id)
    .populate('organizationId', 'name code')
    .populate('householdId', 'householdNumber floor');

  return sendSuccess(res, {
    statusCode: 201,
    message: 'User created successfully',
    data: populated.toSafeJSON(),
  });
});

export const updateUser = asyncHandler(async (req, res) => {
  const target = await User.findById(req.params.id);
  if (!target) {
    throw new ApiError(404, 'User not found');
  }

  const isSelf = target._id.toString() === req.user._id.toString();

  if (req.user.role !== ROLES.SUPER_ADMIN) {
    if (!target.organizationId || target.organizationId.toString() !== req.orgId) {
      throw new ApiError(403, 'Cross-organization user access is prohibited');
    }
    if (target.role === ROLES.SUPER_ADMIN || (target.role === ROLES.ORG_ADMIN && !isSelf)) {
      throw new ApiError(403, 'Only Super Admin can modify Organization Admin accounts');
    }
    if (isSelf && req.body.role && req.body.role !== target.role) {
      throw new ApiError(403, 'You cannot change your own role');
    }
    if (req.body.role === ROLES.SUPER_ADMIN || (req.body.role === ROLES.ORG_ADMIN && target.role !== ROLES.ORG_ADMIN)) {
      throw new ApiError(403, 'Insufficient permissions to assign privileged role');
    }
  }

  if (isSelf && req.body.status === 'SUSPENDED') {
    throw new ApiError(400, 'You cannot suspend your own account');
  }

  if (req.body.householdId !== undefined) {
    if (req.body.householdId && target.role !== ROLES.RESIDENT) {
      throw new ApiError(400, 'Only RESIDENT accounts can be assigned to a household');
    }
    if (req.body.householdId) {
      await assignResidentToHousehold({
        organizationId: target.organizationId,
        householdId: req.body.householdId,
        residentUserId: target._id,
        performedBy: req.user,
        allowReassign: true,
        reason: 'Updated via user management',
        req,
      });
    } else if (target.householdId) {
      await removeResidentFromHousehold({
        organizationId: target.organizationId,
        householdId: target.householdId,
        performedBy: req.user,
        reason: 'Unassigned via user management',
        req,
      });
    }
  }

  const freshTarget = await User.findById(target._id);
  const allowed = ['name', 'phone', 'role', 'status'];
  for (const key of allowed) {
    if (req.body[key] !== undefined) {
      freshTarget[key] = req.body[key];
    }
  }
  if (freshTarget.status !== 'ACTIVE') {
    freshTarget.refreshTokenHash = null;
  }
  await freshTarget.save();

  if (freshTarget.status !== 'ACTIVE') {
    disconnectUserSockets(freshTarget._id);
  }

  await recordAudit({
    req,
    organizationId: freshTarget.organizationId,
    action: 'USER_UPDATE',
    entityType: 'User',
    entityId: freshTarget._id,
    summary: `Updated user ${freshTarget.email} (status=${freshTarget.status}, role=${freshTarget.role})`,
  });

  const populated = await User.findById(freshTarget._id)
    .populate('organizationId', 'name code type')
    .populate('householdId', 'householdNumber floor');

  return sendSuccess(res, {
    message: 'User updated successfully',
    data: populated.toSafeJSON(),
  });
});
