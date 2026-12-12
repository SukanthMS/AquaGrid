import crypto from 'crypto';
import { COMPLAINT_STATUSES, NOTIFICATION_TYPES, ROLES } from '../config/constants.js';
import { Building } from '../models/Building.js';
import { Household } from '../models/Household.js';
import { MaintenanceComplaint } from '../models/MaintenanceComplaint.js';
import { MaintenanceTask } from '../models/MaintenanceTask.js';
import { User } from '../models/User.js';
import { recordAudit } from '../services/auditService.js';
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

const genComplaintCode = () => `CMP-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
const genTaskCode = () => `TSK-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

export const listComplaints = asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePagination(req.query);
  const filter = { organizationId: req.orgId };

  if (req.user.role === ROLES.RESIDENT) {
    filter.reporterUserId = req.user._id;
  } else if (ensureString(req.query.assignedToMe) === 'true') {
    filter.assignedStaffId = req.user._id;
  }

  const status = ensureString(req.query.status);
  const priority = ensureString(req.query.priority);
  const category = ensureString(req.query.category);
  const search = escapeRegex(req.query.search);

  if (status) filter.status = status;
  if (priority) filter.priority = priority;
  if (category) filter.category = category;
  if (search) {
    filter.$or = [
      { complaintCode: { $regex: search, $options: 'i' } },
      { locationDescription: { $regex: search, $options: 'i' } },
      { description: { $regex: search, $options: 'i' } },
    ];
  }

  const [complaints, total] = await Promise.all([
    MaintenanceComplaint.find(filter)
      .populate('reporterUserId', 'name email phone')
      .populate('buildingId', 'name code')
      .populate('householdId', 'householdNumber')
      .populate('assignedStaffId', 'name email phone')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit),
    MaintenanceComplaint.countDocuments(filter),
  ]);

  return sendSuccess(res, {
    message: 'Complaints fetched',
    data: complaints,
    meta: buildPaginationMeta({ total, page, limit }),
  });
});

export const createComplaint = asyncHandler(async (req, res) => {
  const { category, description, locationDescription, buildingId, householdId, priority, lat, lng } =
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
      throw new ApiError(403, 'You can only file complaints for your own assigned household');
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

  const photos = (req.files || []).map((f) => `/uploads/${f.filename}`);

  const complaint = await MaintenanceComplaint.create({
    organizationId: req.orgId,
    complaintCode: genComplaintCode(),
    reporterUserId: req.user._id,
    buildingId: resolvedBuildingId,
    householdId: resolvedHouseholdId,
    category,
    description,
    locationDescription,
    location: {
      lat: lat !== undefined && lat !== '' ? Number(lat) : null,
      lng: lng !== undefined && lng !== '' ? Number(lng) : null,
    },
    photos,
    priority: priority || 'MEDIUM',
    status: COMPLAINT_STATUSES.SUBMITTED,
  });

  await recordAudit({
    req,
    organizationId: req.orgId,
    action: 'COMPLAINT_CREATE',
    entityType: 'MaintenanceComplaint',
    entityId: complaint._id,
    summary: `Submitted ${category} complaint (${complaint.complaintCode})`,
  });

  await notifyOrganizationRoles({
    organizationId: req.orgId,
    roles: [ROLES.ORG_ADMIN, ROLES.WATER_MANAGER],
    type: NOTIFICATION_TYPES.NEW_COMPLAINT,
    title: `New Complaint: ${complaint.complaintCode}`,
    message: `${req.user.name} reported ${category.replace(/_/g, ' ').toLowerCase()} at ${locationDescription}.`,
    entityType: 'MaintenanceComplaint',
    entityId: complaint._id,
    severity: priority === 'CRITICAL' ? 'CRITICAL' : 'WARNING',
  });

  const populated = await MaintenanceComplaint.findById(complaint._id)
    .populate('reporterUserId', 'name email')
    .populate('buildingId', 'name code')
    .populate('householdId', 'householdNumber');

  return sendSuccess(res, {
    statusCode: 201,
    message: 'Complaint submitted successfully',
    data: populated,
  });
});

export const updateComplaint = asyncHandler(async (req, res) => {
  const complaint = await MaintenanceComplaint.findOne({
    _id: req.params.id,
    organizationId: req.orgId,
  });
  if (!complaint) throw new ApiError(404, 'Complaint not found');

  const { status, priority, assignedStaffId, resolutionNotes } = req.body;

  if (req.user.role === ROLES.MAINTENANCE_STAFF) {
    if (complaint.assignedStaffId?.toString() !== req.user._id.toString()) {
      throw new ApiError(403, 'Maintenance staff can only update complaints assigned to them');
    }
    if (assignedStaffId !== undefined) {
      throw new ApiError(403, 'Maintenance staff cannot reassign complaints');
    }
    if (status === COMPLAINT_STATUSES.CLOSED) {
      throw new ApiError(403, 'Only Organization Admin or Water Manager can close complaints');
    }
  }

  if (priority) complaint.priority = priority;
  if (resolutionNotes !== undefined) complaint.resolutionNotes = resolutionNotes;

  if (assignedStaffId) {
    const staff = await User.findOne({
      _id: assignedStaffId,
      organizationId: req.orgId,
      role: ROLES.MAINTENANCE_STAFF,
      status: 'ACTIVE',
    });
    if (!staff) throw new ApiError(404, 'Active maintenance staff member not found');

    complaint.assignedStaffId = staff._id;
    if (complaint.status === COMPLAINT_STATUSES.SUBMITTED) {
      complaint.status = COMPLAINT_STATUSES.ASSIGNED;
    }

    const existingTask = await MaintenanceTask.findOne({
      organizationId: req.orgId,
      complaintId: complaint._id,
    });
    if (existingTask) {
      existingTask.assignedStaffId = staff._id;
      await existingTask.save();
    } else {
      await MaintenanceTask.create({
        organizationId: req.orgId,
        taskCode: genTaskCode(),
        complaintId: complaint._id,
        assignedStaffId: staff._id,
        assignedBy: req.user._id,
        status: 'ASSIGNED',
      });
    }

    await createNotification({
      organizationId: req.orgId,
      recipientUserId: staff._id,
      type: NOTIFICATION_TYPES.COMPLAINT_ASSIGNMENT,
      title: `Task Assigned: ${complaint.complaintCode}`,
      message: `You have been assigned to ${complaint.category.replace(/_/g, ' ').toLowerCase()} at ${complaint.locationDescription}.`,
      entityType: 'MaintenanceComplaint',
      entityId: complaint._id,
      severity: 'INFO',
    });
  }

  if (status) {
    complaint.status = status;
    if (status === COMPLAINT_STATUSES.RESOLVED) {
      complaint.resolvedAt = new Date();
      await createNotification({
        organizationId: req.orgId,
        recipientUserId: complaint.reporterUserId,
        type: NOTIFICATION_TYPES.COMPLAINT_RESOLUTION,
        title: `Complaint Resolved: ${complaint.complaintCode}`,
        message: complaint.resolutionNotes || 'Your maintenance complaint has been resolved.',
        entityType: 'MaintenanceComplaint',
        entityId: complaint._id,
        severity: 'INFO',
      });
    }
    if (status === COMPLAINT_STATUSES.CLOSED) {
      complaint.closedAt = new Date();
    }
  }

  await complaint.save();

  await recordAudit({
    req,
    organizationId: req.orgId,
    action: assignedStaffId ? 'COMPLAINT_ASSIGN' : 'COMPLAINT_UPDATE',
    entityType: 'MaintenanceComplaint',
    entityId: complaint._id,
    summary: `Updated complaint ${complaint.complaintCode} (status=${complaint.status})`,
  });

  const populated = await MaintenanceComplaint.findById(complaint._id)
    .populate('reporterUserId', 'name email')
    .populate('buildingId', 'name code')
    .populate('householdId', 'householdNumber')
    .populate('assignedStaffId', 'name email');

  return sendSuccess(res, {
    message: 'Complaint updated successfully',
    data: populated,
  });
});

export const addComplaintComment = asyncHandler(async (req, res) => {
  const { text } = req.body;
  if (!text?.trim()) throw new ApiError(400, 'Comment text is required');

  const complaint = await MaintenanceComplaint.findOne({
    _id: req.params.id,
    organizationId: req.orgId,
  });
  if (!complaint) throw new ApiError(404, 'Complaint not found');

  if (
    req.user.role === ROLES.RESIDENT &&
    complaint.reporterUserId.toString() !== req.user._id.toString()
  ) {
    throw new ApiError(403, 'Access denied to this complaint');
  }

  complaint.comments.push({
    authorId: req.user._id,
    authorName: req.user.name,
    authorRole: req.user.role,
    text: text.trim(),
  });
  await complaint.save();

  return sendSuccess(res, {
    message: 'Comment added',
    data: complaint,
  });
});
