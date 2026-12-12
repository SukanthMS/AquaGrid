import { ROLES } from '../config/constants.js';
import { runInTransaction } from '../config/db.js';
import { Organization } from '../models/Organization.js';
import { User } from '../models/User.js';
import { ApiError } from '../utils/ApiError.js';
import { sendSuccess } from '../utils/ApiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import {
  buildPaginationMeta,
  ensureString,
  escapeRegex,
  parsePagination,
} from '../utils/pagination.js';
import { recordAudit } from '../services/auditService.js';
import { syncSimulationTimer } from '../services/simulationService.js';
import { disconnectOrgSockets } from '../sockets/socketServer.js';

export const listOrganizations = asyncHandler(async (req, res) => {
  const { page, limit, skip, sort } = parsePagination(req.query, ['name', 'code', 'status', 'type', 'registrationDate']);
  const filter = {};
  const status = ensureString(req.query.status);
  const type = ensureString(req.query.type);
  const search = escapeRegex(req.query.search);
  if (status) filter.status = status;
  if (type) filter.type = type;
  if (search) {
    filter.$or = [
      { name: { $regex: search, $options: 'i' } },
      { code: { $regex: search, $options: 'i' } },
      { city: { $regex: search, $options: 'i' } },
    ];
  }

  const [organizations, total] = await Promise.all([
    Organization.find(filter)
      .populate('adminUserId', 'name email phone status')
      .sort(sort)
      .skip(skip)
      .limit(limit),
    Organization.countDocuments(filter),
  ]);

  return sendSuccess(res, {
    message: 'Organizations fetched successfully',
    data: organizations,
    meta: buildPaginationMeta({ total, page, limit }),
  });
});

export const createOrganization = asyncHandler(async (req, res) => {
  const { adminUser, ...orgPayload } = req.body;

  const existingCode = await Organization.findOne({ code: orgPayload.code });
  if (existingCode) {
    throw new ApiError(409, `Organization code "${orgPayload.code}" is already taken`);
  }

  if (adminUser) {
    const existingEmail = await User.findOne({ email: adminUser.email });
    if (existingEmail) {
      throw new ApiError(409, `User email "${adminUser.email}" already exists`);
    }
  }

  const org = await runInTransaction(async (session) => {
    const opts = session ? { session } : {};
    const [createdOrg] = await Organization.create([orgPayload], opts);

    if (adminUser) {
      const [admin] = await User.create(
        [
          {
            name: adminUser.name,
            email: adminUser.email,
            passwordHash: adminUser.password,
            phone: adminUser.phone || '',
            role: ROLES.ORG_ADMIN,
            organizationId: createdOrg._id,
            status: 'ACTIVE',
          },
        ],
        opts
      );
      createdOrg.adminUserId = admin._id;
      await createdOrg.save(opts);
    }
    return createdOrg;
  });

  await recordAudit({
    req,
    organizationId: org._id,
    action: 'ORGANIZATION_CREATE',
    entityType: 'Organization',
    entityId: org._id,
    summary: `Registered organization ${org.name} (${org.code})`,
  });

  const populated = await Organization.findById(org._id).populate('adminUserId', 'name email phone status');

  return sendSuccess(res, {
    statusCode: 201,
    message: 'Organization created successfully',
    data: populated,
  });
});

export const getOrganizationById = asyncHandler(async (req, res) => {
  const org = await Organization.findById(req.params.id).populate('adminUserId', 'name email phone status');
  if (!org) {
    throw new ApiError(404, 'Organization not found');
  }
  const userCounts = await User.aggregate([
    { $match: { organizationId: org._id } },
    { $group: { _id: '$role', count: { $sum: 1 } } },
  ]);

  return sendSuccess(res, {
    message: 'Organization details fetched',
    data: { organization: org, userCounts },
  });
});

export const updateOrganization = asyncHandler(async (req, res) => {
  const org = await Organization.findById(req.params.id);
  if (!org) {
    throw new ApiError(404, 'Organization not found');
  }

  const allowedFields = [
    'name',
    'type',
    'address',
    'city',
    'state',
    'postalCode',
    'contactEmail',
    'contactNumber',
    'status',
    'location',
  ];
  for (const key of allowedFields) {
    if (req.body[key] !== undefined) {
      org[key] = req.body[key];
    }
  }
  if (req.body.settings?.anomalyThresholds) {
    org.settings.anomalyThresholds = {
      ...org.settings.anomalyThresholds.toObject?.(),
      ...req.body.settings.anomalyThresholds,
    };
  }

  await org.save();

  if (org.status !== 'ACTIVE') {
    await User.updateMany({ organizationId: org._id }, { refreshTokenHash: null });
    disconnectOrgSockets(org._id);
    await syncSimulationTimer(org._id);
  }

  await recordAudit({
    req,
    organizationId: org._id,
    action: 'ORGANIZATION_UPDATE',
    entityType: 'Organization',
    entityId: org._id,
    summary: `Updated organization ${org.name} (${org.status})`,
  });

  return sendSuccess(res, {
    message: 'Organization updated successfully',
    data: org,
  });
});

export const getMyOrganization = asyncHandler(async (req, res) => {
  if (!req.user.organizationId) {
    throw new ApiError(400, 'Current user does not belong to a single organization');
  }
  const org = await Organization.findById(req.user.organizationId).populate(
    'adminUserId',
    'name email phone'
  );
  if (!org) {
    throw new ApiError(404, 'Organization not found');
  }
  return sendSuccess(res, {
    message: 'Organization profile retrieved',
    data: org,
  });
});

export const updateMyOrganization = asyncHandler(async (req, res) => {
  const org = await Organization.findById(req.user.organizationId);
  if (!org) {
    throw new ApiError(404, 'Organization not found');
  }
  const allowedFields = [
    'name',
    'address',
    'city',
    'state',
    'postalCode',
    'contactEmail',
    'contactNumber',
    'location',
  ];
  for (const key of allowedFields) {
    if (req.body[key] !== undefined) {
      org[key] = req.body[key];
    }
  }
  if (req.body.settings?.anomalyThresholds) {
    org.settings.anomalyThresholds = {
      ...org.settings.anomalyThresholds.toObject?.(),
      ...req.body.settings.anomalyThresholds,
    };
  }
  await org.save();

  if (org.status !== 'ACTIVE') {
    await User.updateMany({ organizationId: org._id }, { refreshTokenHash: null });
    disconnectOrgSockets(org._id);
    await syncSimulationTimer(org._id);
  }

  await recordAudit({
    req,
    organizationId: org._id,
    action: 'ORGANIZATION_SETTINGS_UPDATE',
    entityType: 'Organization',
    entityId: org._id,
    summary: `Updated settings/profile for ${org.name}`,
  });

  return sendSuccess(res, {
    message: 'Organization settings updated',
    data: org,
  });
});
