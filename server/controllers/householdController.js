import crypto from 'crypto';
import mongoose from 'mongoose';
import { NOTIFICATION_TYPES, ROLES } from '../config/constants.js';
import { Building } from '../models/Building.js';
import { Household } from '../models/Household.js';
import { HouseholdAssignmentRequest } from '../models/HouseholdAssignmentRequest.js';
import { MeterReading } from '../models/MeterReading.js';
import { User } from '../models/User.js';
import { WaterMeter } from '../models/WaterMeter.js';
import { recordAudit } from '../services/auditService.js';
import {
  assignResidentToHousehold,
  removeResidentFromHousehold,
} from '../services/householdAssignmentService.js';
import { createNotification, notifyOrganizationRoles } from '../services/notificationService.js';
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

const genReqCode = () => `HREQ-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

export const listHouseholds = asyncHandler(async (req, res) => {
  const { page, limit, skip, sort } = parsePagination(req.query, ['householdNumber', 'floor', 'occupantsCount', 'status']);
  const filter = { organizationId: req.orgId };

  if (req.user.role === ROLES.RESIDENT) {
    filter.residentUserId = req.user._id;
  } else {
    const buildingId = ensureString(req.query.buildingId);
    const floor = escapeRegex(req.query.floor);
    const status = ensureString(req.query.status);
    const connectionType = ensureString(req.query.connectionType);
    const assignmentStatus = ensureString(req.query.assignmentStatus);
    const search = escapeRegex(req.query.search);

    if (buildingId) {
      if (!isValidObjectId(buildingId)) throw new ApiError(400, 'Invalid buildingId');
      filter.buildingId = buildingId;
    }
    if (floor) filter.floor = { $regex: floor, $options: 'i' };
    if (status) filter.status = status;
    if (connectionType) filter.connectionType = connectionType;
    if (assignmentStatus === 'ASSIGNED') {
      filter.residentUserId = { $ne: null };
    } else if (assignmentStatus === 'UNASSIGNED') {
      filter.residentUserId = null;
    }

    if (search) {
      const searchRegex = { $regex: search, $options: 'i' };
      const matchingBuildings = await Building.find({
        organizationId: req.orgId,
        $or: [{ name: searchRegex }, { code: searchRegex }],
      }).select('_id');

      filter.$or = [
        { householdNumber: searchRegex },
        { floor: searchRegex },
        ...(matchingBuildings.length
          ? [{ buildingId: { $in: matchingBuildings.map((b) => b._id) } }]
          : []),
      ];
    }
  }

  const [households, total] = await Promise.all([
    Household.find(filter)
      .populate('buildingId', 'name code')
      .populate('residentUserId', 'name email phone status assignmentStatus')
      .sort(sort)
      .skip(skip)
      .limit(limit),
    Household.countDocuments(filter),
  ]);

  const orgObjectId = new mongoose.Types.ObjectId(req.orgId);
  const hIds = households.map((h) => h._id);
  const [meters, consumptionAgg] = await Promise.all([
    WaterMeter.find({ organizationId: req.orgId, householdId: { $in: hIds } }).select(
      'meterCode serialNumber currentReadingM3 householdId status'
    ),
    MeterReading.aggregate([
      { $match: { organizationId: orgObjectId, householdId: { $in: hIds } } },
      { $group: { _id: '$householdId', totalConsumptionM3: { $sum: '$consumptionM3' } } },
    ]),
  ]);

  const meterMap = Object.fromEntries(
    meters.filter((m) => m.householdId).map((m) => [m.householdId.toString(), m])
  );
  const consMap = Object.fromEntries(
    consumptionAgg.map((c) => [c._id.toString(), Number(c.totalConsumptionM3.toFixed(2))])
  );

  const enriched = households.map((h) => {
    const obj = h.toObject();
    if (req.user.role === ROLES.RESIDENT) {
      delete obj.assignmentHistory;
    }
    return {
      ...obj,
      meter: meterMap[h._id.toString()] || null,
      totalConsumptionM3: consMap[h._id.toString()] || 0,
    };
  });

  return sendSuccess(res, {
    message: 'Households fetched',
    data: enriched,
    meta: buildPaginationMeta({ total, page, limit }),
  });
});

export const createHousehold = asyncHandler(async (req, res) => {
  const { buildingId, householdNumber, floor, residentUserId, occupantsCount, connectionType, status } =
    req.body;

  const building = await Building.findOne({ _id: buildingId, organizationId: req.orgId });
  if (!building) {
    throw new ApiError(404, 'Building not found in your organization');
  }

  if (residentUserId) {
    const candidate = await User.findOne({
      _id: residentUserId,
      organizationId: req.orgId,
      role: ROLES.RESIDENT,
    });
    if (!candidate) {
      throw new ApiError(404, 'Resident user not found in your organization');
    }
    if (candidate.status !== 'ACTIVE') {
      throw new ApiError(400, 'Cannot assign a suspended or inactive resident');
    }
    const existingHh = await Household.findOne({
      organizationId: req.orgId,
      residentUserId: candidate._id,
    });
    if (existingHh) {
      throw new ApiError(
        409,
        `Resident ${candidate.name} is already assigned to household ${existingHh.householdNumber}. Leave resident unassigned here or use Reassign.`
      );
    }
  }

  const household = await Household.create({
    organizationId: req.orgId,
    buildingId,
    householdNumber,
    floor,
    residentUserId: null,
    occupantsCount,
    connectionType,
    status: status || 'ACTIVE',
  });

  await recordAudit({
    req,
    organizationId: req.orgId,
    action: 'HOUSEHOLD_CREATE',
    entityType: 'Household',
    entityId: household._id,
    summary: `Created household ${household.householdNumber} in ${building.name}`,
  });

  if (residentUserId) {
    const assigned = await assignResidentToHousehold({
      organizationId: req.orgId,
      householdId: household._id,
      residentUserId,
      performedBy: req.user,
      allowReassign: false,
      reason: 'Assigned during household creation',
      req,
    });
    return sendSuccess(res, {
      statusCode: 201,
      message: 'Household created and resident assigned successfully',
      data: assigned,
    });
  }

  const populated = await Household.findById(household._id)
    .populate('buildingId', 'name code')
    .populate('residentUserId', 'name email phone');

  return sendSuccess(res, {
    statusCode: 201,
    message: 'Household created successfully',
    data: populated,
  });
});

export const updateHousehold = asyncHandler(async (req, res) => {
  const household = await Household.findOne({ _id: req.params.id, organizationId: req.orgId });
  if (!household) {
    throw new ApiError(404, 'Household not found');
  }

  const fields = ['householdNumber', 'floor', 'occupantsCount', 'connectionType', 'status'];
  for (const k of fields) {
    if (req.body[k] !== undefined) {
      household[k] = req.body[k];
    }
  }
  await household.save();

  if (req.body.residentUserId !== undefined) {
    const currentId = household.residentUserId?.toString() || null;
    const nextId = req.body.residentUserId || null;

    if (nextId === null && currentId !== null) {
      await removeResidentFromHousehold({
        organizationId: req.orgId,
        householdId: household._id,
        performedBy: req.user,
        reason: 'Removed via household edit',
        req,
      });
    } else if (nextId && nextId !== currentId) {
      await assignResidentToHousehold({
        organizationId: req.orgId,
        householdId: household._id,
        residentUserId: nextId,
        performedBy: req.user,
        allowReassign: true,
        reason: 'Updated via household edit',
        req,
      });
    }
  }

  await recordAudit({
    req,
    organizationId: req.orgId,
    action: 'HOUSEHOLD_UPDATE',
    entityType: 'Household',
    entityId: household._id,
    summary: `Updated household ${household.householdNumber}`,
  });

  const populated = await Household.findById(household._id)
    .populate('buildingId', 'name code')
    .populate('residentUserId', 'name email phone status assignmentStatus');

  return sendSuccess(res, {
    message: 'Household updated successfully',
    data: populated,
  });
});

export const listUnassignedResidents = asyncHandler(async (req, res) => {
  const assignedHouseholdUsers = await Household.find({
    organizationId: req.orgId,
    residentUserId: { $ne: null },
  }).distinct('residentUserId');

  const filter = {
    organizationId: req.orgId,
    role: ROLES.RESIDENT,
    status: 'ACTIVE',
    _id: { $nin: assignedHouseholdUsers },
  };
  if (req.query.search) {
    filter.$or = [
      { name: { $regex: req.query.search, $options: 'i' } },
      { email: { $regex: req.query.search, $options: 'i' } },
    ];
  }

  const residents = await User.find(filter)
    .select('name email phone status assignmentStatus createdAt')
    .sort({ createdAt: -1 });

  return sendSuccess(res, {
    message: 'Unassigned residents fetched',
    data: residents,
  });
});

export const assignResident = asyncHandler(async (req, res) => {
  const { residentUserId, allowReassign, reason } = req.body;
  const updated = await assignResidentToHousehold({
    organizationId: req.orgId,
    householdId: req.params.id,
    residentUserId,
    performedBy: req.user,
    allowReassign: Boolean(allowReassign),
    reason,
    req,
  });

  return sendSuccess(res, {
    message: 'Resident assigned to household successfully',
    data: updated,
  });
});

export const removeResident = asyncHandler(async (req, res) => {
  const updated = await removeResidentFromHousehold({
    organizationId: req.orgId,
    householdId: req.params.id,
    performedBy: req.user,
    reason: req.body?.reason || '',
    req,
  });

  return sendSuccess(res, {
    message: 'Resident removed from household',
    data: updated,
  });
});

export const getHouseholdAssignmentHistory = asyncHandler(async (req, res) => {
  const household = await Household.findOne({ _id: req.params.id, organizationId: req.orgId })
    .populate('buildingId', 'name code')
    .populate('residentUserId', 'name email')
    .populate('assignmentHistory.performedBy', 'name role');
  if (!household) throw new ApiError(404, 'Household not found');

  return sendSuccess(res, {
    message: 'Assignment history retrieved',
    data: {
      householdNumber: household.householdNumber,
      building: household.buildingId,
      currentResident: household.residentUserId,
      history: [...(household.assignmentHistory || [])].reverse(),
    },
  });
});

export const listAssignmentRequests = asyncHandler(async (req, res) => {
  const filter = { organizationId: req.orgId };
  if (req.user.role === ROLES.RESIDENT) {
    filter.residentUserId = req.user._id;
  } else if (req.query.status) {
    filter.status = req.query.status;
  }

  const requests = await HouseholdAssignmentRequest.find(filter)
    .populate('residentUserId', 'name email phone assignmentStatus')
    .populate('buildingId', 'name code')
    .populate('assignedHouseholdId', 'householdNumber floor')
    .populate('reviewedBy', 'name role')
    .sort({ createdAt: -1 });

  return sendSuccess(res, {
    message: 'Household assignment requests fetched',
    data: requests,
  });
});

export const createAssignmentRequest = asyncHandler(async (req, res) => {
  const existingHousehold = await Household.findOne({
    organizationId: req.orgId,
    residentUserId: req.user._id,
  });
  if (existingHousehold) {
    throw new ApiError(
      400,
      `You are already assigned to household ${existingHousehold.householdNumber}`
    );
  }

  const existingPending = await HouseholdAssignmentRequest.findOne({
    organizationId: req.orgId,
    residentUserId: req.user._id,
    status: 'PENDING',
  });
  if (existingPending) {
    throw new ApiError(409, 'You already have a pending household assignment request');
  }

  const { buildingId, requestedFloor, requestedHouseholdNumber, occupantsCount, notes } = req.body;
  if (buildingId) {
    const b = await Building.findOne({ _id: buildingId, organizationId: req.orgId });
    if (!b) throw new ApiError(404, 'Building not found in your organization');
  }

  const reqDoc = await HouseholdAssignmentRequest.create({
    organizationId: req.orgId,
    requestCode: genReqCode(),
    residentUserId: req.user._id,
    buildingId: buildingId || null,
    requestedFloor,
    requestedHouseholdNumber,
    occupantsCount,
    notes,
    status: 'PENDING',
  });

  await User.findByIdAndUpdate(req.user._id, { assignmentStatus: 'PENDING_APPROVAL' });

  await recordAudit({
    req,
    organizationId: req.orgId,
    action: 'HOUSEHOLD_ASSIGNMENT_REQUEST_CREATE',
    entityType: 'HouseholdAssignmentRequest',
    entityId: reqDoc._id,
    summary: `Resident ${req.user.email} requested assignment to unit ${requestedHouseholdNumber}`,
  });

  await notifyOrganizationRoles({
    organizationId: req.orgId,
    roles: [ROLES.ORG_ADMIN],
    type: NOTIFICATION_TYPES.SYSTEM,
    title: 'New Household Assignment Request',
    message: `${req.user.name} requested assignment to unit ${requestedHouseholdNumber}.`,
    entityType: 'HouseholdAssignmentRequest',
    entityId: reqDoc._id,
    severity: 'INFO',
  });

  const populated = await HouseholdAssignmentRequest.findById(reqDoc._id).populate(
    'buildingId',
    'name code'
  );

  return sendSuccess(res, {
    statusCode: 201,
    message: 'Household assignment request submitted',
    data: populated,
  });
});

export const reviewAssignmentRequest = asyncHandler(async (req, res) => {
  const { status, householdId, rejectionReason } = req.body;

  const reqDoc = await HouseholdAssignmentRequest.findOne({
    _id: req.params.requestId,
    organizationId: req.orgId,
  });
  if (!reqDoc) throw new ApiError(404, 'Assignment request not found');
  if (reqDoc.status !== 'PENDING') {
    throw new ApiError(400, `Request has already been ${reqDoc.status.toLowerCase()}`);
  }

  if (status === 'REJECTED') {
    if (!rejectionReason?.trim()) {
      throw new ApiError(400, 'Rejection reason is required');
    }
    reqDoc.status = 'REJECTED';
    reqDoc.rejectionReason = rejectionReason.trim();
    reqDoc.reviewedBy = req.user._id;
    reqDoc.reviewedAt = new Date();
    await reqDoc.save();

    await User.findByIdAndUpdate(reqDoc.residentUserId, { assignmentStatus: 'UNASSIGNED' });

    await recordAudit({
      req,
      organizationId: req.orgId,
      action: 'ASSIGNMENT_REQUEST_REJECT',
      entityType: 'HouseholdAssignmentRequest',
      entityId: reqDoc._id,
      summary: `Rejected assignment request ${reqDoc.requestCode}: ${reqDoc.rejectionReason}`,
    });

    await createNotification({
      organizationId: req.orgId,
      recipientUserId: reqDoc.residentUserId,
      type: NOTIFICATION_TYPES.SYSTEM,
      title: 'Household Assignment Request Rejected',
      message: `Your request (${reqDoc.requestCode}) was rejected: ${reqDoc.rejectionReason}`,
      entityType: 'HouseholdAssignmentRequest',
      entityId: reqDoc._id,
      severity: 'WARNING',
    });

    return sendSuccess(res, {
      message: 'Assignment request rejected',
      data: reqDoc,
    });
  }

  if (!householdId) {
    throw new ApiError(400, 'Select a household to approve this assignment request');
  }

  const assignedHousehold = await assignResidentToHousehold({
    organizationId: req.orgId,
    householdId,
    residentUserId: reqDoc.residentUserId,
    performedBy: req.user,
    allowReassign: false,
    reason: `Approved assignment request ${reqDoc.requestCode}`,
    req,
  });

  return sendSuccess(res, {
    message: 'Assignment request approved and resident assigned',
    data: assignedHousehold,
  });
});
