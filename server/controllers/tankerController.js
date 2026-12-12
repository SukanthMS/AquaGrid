import crypto from 'crypto';
import { NOTIFICATION_TYPES, ROLES, TANKER_STATUSES } from '../config/constants.js';
import { Building } from '../models/Building.js';
import { Household } from '../models/Household.js';
import { TankerRequest } from '../models/TankerRequest.js';
import { recordAudit } from '../services/auditService.js';
import { createNotification, notifyOrganizationRoles } from '../services/notificationService.js';
import { ApiError } from '../utils/ApiError.js';
import { sendSuccess } from '../utils/ApiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import {
  buildPaginationMeta,
  ensureString,
  isValidObjectId,
  parsePagination,
} from '../utils/pagination.js';

const genCode = () => `TNK-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

export const listTankerRequests = asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePagination(req.query);
  const filter = { organizationId: req.orgId };

  const status = ensureString(req.query.status);
  if (status) filter.status = status;

  if (req.user.role === ROLES.RESIDENT) {
    filter.requestedByUserId = req.user._id;
  } else {
    const buildingId = ensureString(req.query.buildingId);
    if (buildingId) {
      if (!isValidObjectId(buildingId)) throw new ApiError(400, 'Invalid buildingId');
      filter.buildingId = buildingId;
    }
  }

  const [requests, total] = await Promise.all([
    TankerRequest.find(filter)
      .populate('requestedByUserId', 'name email phone')
      .populate('householdId', 'householdNumber floor')
      .populate('buildingId', 'name code')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit),
    TankerRequest.countDocuments(filter),
  ]);

  return sendSuccess(res, {
    message: 'Tanker requests fetched',
    data: requests,
    meta: buildPaginationMeta({ total, page, limit }),
  });
});

export const createTankerRequest = asyncHandler(async (req, res) => {
  const { householdId, buildingId, requiredLitres, reason, requestedDate, deliveryAddress, location } =
    req.body;

  let resolvedHouseholdId = householdId || req.user.householdId || null;
  let resolvedBuildingId = buildingId || null;

  if (resolvedHouseholdId) {
    if (!isValidObjectId(String(resolvedHouseholdId))) {
      throw new ApiError(400, 'Invalid householdId');
    }
    const h = await Household.findOne({ _id: resolvedHouseholdId, organizationId: req.orgId });
    if (!h) throw new ApiError(404, 'Household not found');
    if (
      req.user.role === ROLES.RESIDENT &&
      h.residentUserId?.toString() !== req.user._id.toString()
    ) {
      throw new ApiError(403, 'You can only request tankers for your own assigned household');
    }
    resolvedBuildingId = resolvedBuildingId || h.buildingId;
  }

  if (resolvedBuildingId) {
    if (!isValidObjectId(String(resolvedBuildingId))) {
      throw new ApiError(400, 'Invalid buildingId');
    }
    const b = await Building.exists({ _id: resolvedBuildingId, organizationId: req.orgId });
    if (!b) throw new ApiError(404, 'Building not found in your organization');
  }

  const doc = await TankerRequest.create({
    organizationId: req.orgId,
    requestCode: genCode(),
    requestedByUserId: req.user._id,
    householdId: resolvedHouseholdId,
    buildingId: resolvedBuildingId,
    requiredLitres,
    reason,
    requestedDate: new Date(requestedDate),
    deliveryAddress,
    location: location || { lat: null, lng: null },
    status: TANKER_STATUSES.PENDING,
  });

  await recordAudit({
    req,
    organizationId: req.orgId,
    action: 'TANKER_REQUEST_CREATE',
    entityType: 'TankerRequest',
    entityId: doc._id,
    summary: `Tanker request ${doc.requestCode} for ${requiredLitres} L submitted`,
  });

  await notifyOrganizationRoles({
    organizationId: req.orgId,
    roles: [ROLES.ORG_ADMIN, ROLES.WATER_MANAGER],
    type: NOTIFICATION_TYPES.SYSTEM,
    title: 'New Tanker Request',
    message: `${req.user.name} requested a ${requiredLitres} L water tanker (${doc.requestCode}).`,
    entityType: 'TankerRequest',
    entityId: doc._id,
  });

  return sendSuccess(res, {
    statusCode: 201,
    message: 'Tanker request submitted successfully',
    data: doc,
  });
});

export const updateTankerRequest = asyncHandler(async (req, res) => {
  const { status, rejectionReason, scheduledDeliveryDate, deliveredLitres, tankerDetails } = req.body;
  const doc = await TankerRequest.findOne({ _id: req.params.id, organizationId: req.orgId });
  if (!doc) throw new ApiError(404, 'Tanker request not found');

  if (status === TANKER_STATUSES.REJECTED && !rejectionReason?.trim()) {
    throw new ApiError(400, 'Rejection reason is required when rejecting a tanker request');
  }

  doc.status = status;
  doc.reviewedBy = req.user._id;
  if (rejectionReason !== undefined) doc.rejectionReason = rejectionReason;
  if (scheduledDeliveryDate !== undefined) {
    doc.scheduledDeliveryDate = scheduledDeliveryDate ? new Date(scheduledDeliveryDate) : null;
  }
  if (tankerDetails) {
    doc.tankerDetails = { ...doc.tankerDetails?.toObject?.(), ...tankerDetails };
  }
  if (status === TANKER_STATUSES.DELIVERED) {
    doc.deliveredLitres = deliveredLitres !== undefined ? deliveredLitres : doc.requiredLitres;
    doc.deliveredAt = new Date();
  }

  await doc.save();

  await recordAudit({
    req,
    organizationId: req.orgId,
    action: 'TANKER_REQUEST_UPDATE',
    entityType: 'TankerRequest',
    entityId: doc._id,
    summary: `Tanker request ${doc.requestCode} updated to ${status}`,
  });

  if (
    [TANKER_STATUSES.APPROVED, TANKER_STATUSES.SCHEDULED, TANKER_STATUSES.DELIVERED, TANKER_STATUSES.REJECTED].includes(
      status
    )
  ) {
    await createNotification({
      organizationId: req.orgId,
      recipientUserId: doc.requestedByUserId,
      type:
        status === TANKER_STATUSES.DELIVERED
          ? NOTIFICATION_TYPES.TANKER_DELIVERY
          : NOTIFICATION_TYPES.TANKER_APPROVAL,
      title: `Tanker Request ${status}`,
      message:
        status === TANKER_STATUSES.REJECTED
          ? `Your tanker request ${doc.requestCode} was rejected: ${doc.rejectionReason}`
          : `Your tanker request ${doc.requestCode} is now ${status.replace(/_/g, ' ').toLowerCase()}.`,
      entityType: 'TankerRequest',
      entityId: doc._id,
      severity: status === TANKER_STATUSES.REJECTED ? 'WARNING' : 'INFO',
    });
  }

  const populated = await TankerRequest.findById(doc._id)
    .populate('requestedByUserId', 'name email phone')
    .populate('householdId', 'householdNumber')
    .populate('buildingId', 'name code');

  return sendSuccess(res, {
    message: `Tanker request updated to ${status}`,
    data: populated,
  });
});
