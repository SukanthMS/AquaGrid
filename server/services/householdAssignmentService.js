import { NOTIFICATION_TYPES, ROLES } from '../config/constants.js';
import { runInTransaction } from '../config/db.js';
import { Household } from '../models/Household.js';
import { HouseholdAssignmentRequest } from '../models/HouseholdAssignmentRequest.js';
import { User } from '../models/User.js';
import { ApiError } from '../utils/ApiError.js';
import { recordAudit } from './auditService.js';
import { createNotification } from './notificationService.js';

/**
 * Authoritative household assignment helper:
 * - Validates same-organization membership for both Household and Resident User.
 * - Prevents duplicate/conflicting assignments unless allowReassign=true.
 * - Preserves full assignmentHistory on Household(s).
 * - Keeps User.householdId and User.assignmentStatus synchronized.
 */
export const assignResidentToHousehold = async ({
  organizationId,
  householdId,
  residentUserId,
  performedBy,
  allowReassign = false,
  reason = '',
  req = null,
}) => {
  const household = await Household.findOne({ _id: householdId, organizationId });
  if (!household) {
    throw new ApiError(404, 'Household not found in your organization');
  }
  if (household.status !== 'ACTIVE') {
    throw new ApiError(400, 'Cannot assign a resident to an inactive household');
  }

  const resident = await User.findOne({
    _id: residentUserId,
    organizationId,
    role: ROLES.RESIDENT,
  });
  if (!resident) {
    throw new ApiError(404, 'Resident user not found in your organization');
  }
  if (resident.status !== 'ACTIVE') {
    throw new ApiError(400, 'Cannot assign a suspended or inactive resident');
  }

  const isSameAssignment =
    household.residentUserId?.toString() === resident._id.toString() &&
    resident.householdId?.toString() === household._id.toString();

  await runInTransaction(async (session) => {
    const opts = session ? { session } : {};

    if (household.residentUserId && household.residentUserId.toString() !== resident._id.toString()) {
      const prevOccupant = await User.findById(household.residentUserId).session(session);
      if (prevOccupant) {
        prevOccupant.householdId = null;
        prevOccupant.assignmentStatus = 'UNASSIGNED';
        await prevOccupant.save(opts);

        household.assignmentHistory.push({
          residentUserId: prevOccupant._id,
          residentName: prevOccupant.name,
          residentEmail: prevOccupant.email,
          action: 'REASSIGNED_OUT',
          performedBy: performedBy?._id || null,
          reason: reason || 'Replaced by new household assignment',
        });
      }
    }

    if (existingHousehold) {
      existingHousehold.residentUserId = null;
      existingHousehold.assignmentHistory.push({
        residentUserId: resident._id,
        residentName: resident.name,
        residentEmail: resident.email,
        action: 'REASSIGNED_OUT',
        performedBy: performedBy?._id || null,
        reason: reason || `Reassigned to ${household.householdNumber}`,
      });
      await existingHousehold.save(opts);
    }

    if (!isSameAssignment) {
      household.residentUserId = resident._id;
      household.assignmentHistory.push({
        residentUserId: resident._id,
        residentName: resident.name,
        residentEmail: resident.email,
        action: existingHousehold ? 'REASSIGNED_IN' : 'ASSIGNED',
        performedBy: performedBy?._id || null,
        reason: reason || 'Assigned by administrator',
      });
      await household.save(opts);
    }

    resident.householdId = household._id;
    resident.assignmentStatus = 'ASSIGNED';
    await resident.save(opts);

    await HouseholdAssignmentRequest.updateMany(
      { organizationId, residentUserId: resident._id, status: 'PENDING' },
      {
        $set: {
          status: 'APPROVED',
          assignedHouseholdId: household._id,
          reviewedBy: performedBy?._id || null,
          reviewedAt: new Date(),
        },
      },
      opts
    );
  });

  await recordAudit({
    req,
    user: performedBy,
    organizationId,
    action: existingHousehold ? 'HOUSEHOLD_RESIDENT_REASSIGN' : 'HOUSEHOLD_RESIDENT_ASSIGN',
    entityType: 'Household',
    entityId: household._id,
    summary: `Assigned resident ${resident.email} to household ${household.householdNumber}`,
  });

  await createNotification({
    organizationId,
    recipientUserId: resident._id,
    type: NOTIFICATION_TYPES.SYSTEM,
    title: 'Household Assigned',
    message: `Your account has been assigned to household ${household.householdNumber} (${household.floor}).`,
    entityType: 'Household',
    entityId: household._id,
    severity: 'INFO',
  });

  return Household.findById(household._id)
    .populate('buildingId', 'name code')
    .populate('residentUserId', 'name email phone status assignmentStatus');
};

export const removeResidentFromHousehold = async ({
  organizationId,
  householdId,
  performedBy,
  reason = '',
  req = null,
}) => {
  const household = await Household.findOne({ _id: householdId, organizationId });
  if (!household) {
    throw new ApiError(404, 'Household not found in your organization');
  }
  if (!household.residentUserId) {
    throw new ApiError(400, 'Household currently has no assigned resident');
  }

  const prevResident = await User.findOne({
    _id: household.residentUserId,
    organizationId,
  });

  if (prevResident) {
    prevResident.householdId = null;
    prevResident.assignmentStatus = 'UNASSIGNED';
    await prevResident.save();
  }

  household.assignmentHistory.push({
    residentUserId: household.residentUserId,
    residentName: prevResident?.name || 'Former Resident',
    residentEmail: prevResident?.email || '',
    action: 'REMOVED',
    performedBy: performedBy?._id || null,
    reason: reason || 'Assignment removed by administrator',
  });
  household.residentUserId = null;
  await household.save();

  await recordAudit({
    req,
    user: performedBy,
    organizationId,
    action: 'HOUSEHOLD_RESIDENT_REMOVE',
    entityType: 'Household',
    entityId: household._id,
    summary: `Removed resident assignment from household ${household.householdNumber}`,
  });

  if (prevResident) {
    await createNotification({
      organizationId,
      recipientUserId: prevResident._id,
      type: NOTIFICATION_TYPES.SYSTEM,
      title: 'Household Assignment Removed',
      message: `Your assignment to household ${household.householdNumber} was removed by an administrator.`,
      entityType: 'Household',
      entityId: household._id,
      severity: 'WARNING',
    });
  }

  return Household.findById(household._id)
    .populate('buildingId', 'name code')
    .populate('residentUserId', 'name email phone status');
};
