import { COMPLAINT_STATUSES, NOTIFICATION_TYPES, ROLES } from '../config/constants.js';
import { MaintenanceComplaint } from '../models/MaintenanceComplaint.js';
import { MaintenanceTask } from '../models/MaintenanceTask.js';
import { recordAudit } from '../services/auditService.js';
import { createNotification } from '../services/notificationService.js';
import { ApiError } from '../utils/ApiError.js';
import { sendSuccess } from '../utils/ApiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const listMaintenanceTasks = asyncHandler(async (req, res) => {
  const filter = { organizationId: req.orgId };
  if (req.user.role === ROLES.MAINTENANCE_STAFF) {
    filter.assignedStaffId = req.user._id;
  }
  if (req.query.status) filter.status = req.query.status;

  const tasks = await MaintenanceTask.find(filter)
    .populate({
      path: 'complaintId',
      populate: [
        { path: 'reporterUserId', select: 'name phone email' },
        { path: 'buildingId', select: 'name code' },
        { path: 'householdId', select: 'householdNumber' },
      ],
    })
    .populate('assignedStaffId', 'name email phone')
    .sort({ createdAt: -1 });

  return sendSuccess(res, {
    message: 'Maintenance tasks fetched',
    data: tasks,
  });
});

export const updateMaintenanceTask = asyncHandler(async (req, res) => {
  const task = await MaintenanceTask.findOne({ _id: req.params.id, organizationId: req.orgId });
  if (!task) throw new ApiError(404, 'Maintenance task not found');

  if (
    req.user.role === ROLES.MAINTENANCE_STAFF &&
    task.assignedStaffId.toString() !== req.user._id.toString()
  ) {
    throw new ApiError(403, 'You can only update tasks assigned to you');
  }

  const { status, inspectionNotes, repairDetails, completionReport } = req.body;
  if (inspectionNotes !== undefined) task.inspectionNotes = inspectionNotes;
  if (repairDetails !== undefined) task.repairDetails = repairDetails;
  if (completionReport !== undefined) task.completionReport = completionReport;

  const uploadedPhotos = (req.files || []).map((f) => `/uploads/${f.filename}`);
  if (uploadedPhotos.length) {
    task.completionPhotos.push(...uploadedPhotos);
  }

  if (status) {
    task.status = status;
    if (status === 'IN_PROGRESS' && !task.startedAt) {
      task.startedAt = new Date();
      await MaintenanceComplaint.findByIdAndUpdate(task.complaintId, {
        status: COMPLAINT_STATUSES.IN_PROGRESS,
      });
    }
    if (status === 'COMPLETED') {
      task.completedAt = new Date();
      const complaint = await MaintenanceComplaint.findByIdAndUpdate(
        task.complaintId,
        {
          status: COMPLAINT_STATUSES.RESOLVED,
          resolvedAt: new Date(),
          resolutionNotes: completionReport || repairDetails || 'Maintenance completed',
        },
        { new: true }
      );
      if (complaint) {
        await createNotification({
          organizationId: req.orgId,
          recipientUserId: complaint.reporterUserId,
          type: NOTIFICATION_TYPES.COMPLAINT_RESOLUTION,
          title: `Complaint Resolved: ${complaint.complaintCode}`,
          message: complaint.resolutionNotes,
          entityType: 'MaintenanceComplaint',
          entityId: complaint._id,
          severity: 'INFO',
        });
      }
    }
  }

  await task.save();

  await recordAudit({
    req,
    organizationId: req.orgId,
    action: 'MAINTENANCE_TASK_UPDATE',
    entityType: 'MaintenanceTask',
    entityId: task._id,
    summary: `Updated task ${task.taskCode} (status=${task.status})`,
  });

  const populated = await MaintenanceTask.findById(task._id)
    .populate('complaintId')
    .populate('assignedStaffId', 'name email');

  return sendSuccess(res, {
    message: 'Maintenance task updated',
    data: populated,
  });
});
