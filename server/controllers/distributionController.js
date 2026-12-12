import crypto from 'crypto';
import mongoose from 'mongoose';
import { DISTRIBUTION_STATUSES, NOTIFICATION_TYPES, ROLES } from '../config/constants.js';
import { runInTransaction } from '../config/db.js';
import { Building } from '../models/Building.js';
import { Household } from '../models/Household.js';
import { User } from '../models/User.js';
import { WaterDistribution } from '../models/WaterDistribution.js';
import { WaterTank } from '../models/WaterTank.js';
import { recordAudit } from '../services/auditService.js';
import { notifyOrganizationRoles } from '../services/notificationService.js';
import { adjustTankLevel } from '../services/tankService.js';
import { ApiError } from '../utils/ApiError.js';
import { sendSuccess } from '../utils/ApiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import {
  buildPaginationMeta,
  ensureString,
  isValidObjectId,
  parsePagination,
} from '../utils/pagination.js';

const genCode = () => `DST-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

const VALID_TRANSITIONS = {
  PLANNED: ['APPROVED', 'CANCELLED'],
  APPROVED: ['IN_PROGRESS', 'CANCELLED'],
  IN_PROGRESS: ['COMPLETED', 'CANCELLED'],
  COMPLETED: [],
  CANCELLED: [],
};

// Lightweight per-tank mutex for standalone MongoDB where multi-doc transactions are unavailable
const tankDistributionLocks = new Map();
const withTankLock = async (tankId, fn) => {
  const key = tankId.toString();
  const prev = tankDistributionLocks.get(key) || Promise.resolve();
  let release;
  const gate = new Promise((resolve) => {
    release = resolve;
  });
  tankDistributionLocks.set(key, prev.then(() => gate));
  await prev;
  try {
    return await fn();
  } finally {
    release();
    if (tankDistributionLocks.get(key) === gate) {
      tankDistributionLocks.delete(key);
    }
  }
};

export const listDistributions = asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePagination(req.query);
  const filter = { organizationId: req.orgId };

  const status = ensureString(req.query.status);
  const sourceTankId = ensureString(req.query.sourceTankId);
  const destinationBuildingId = ensureString(req.query.destinationBuildingId);

  if (status) filter.status = status;
  if (sourceTankId) {
    if (!isValidObjectId(sourceTankId)) throw new ApiError(400, 'Invalid sourceTankId');
    filter.sourceTankId = sourceTankId;
  }
  if (destinationBuildingId) {
    if (!isValidObjectId(destinationBuildingId)) throw new ApiError(400, 'Invalid destinationBuildingId');
    filter.destinationBuildingId = destinationBuildingId;
  }

  const [distributions, total] = await Promise.all([
    WaterDistribution.find(filter)
      .populate('sourceTankId', 'name tankCode currentQuantityLitres capacityLitres')
      .populate('destinationBuildingId', 'name code')
      .populate('destinationHouseholdId', 'householdNumber floor')
      .populate('responsibleStaffId', 'name email role')
      .sort({ distributionDate: -1, createdAt: -1 })
      .skip(skip)
      .limit(limit),
    WaterDistribution.countDocuments(filter),
  ]);

  return sendSuccess(res, {
    message: 'Water distributions fetched',
    data: distributions,
    meta: buildPaginationMeta({ total, page, limit }),
  });
});

export const createDistribution = asyncHandler(async (req, res) => {
  const {
    sourceTankId,
    destinationBuildingId,
    destinationHouseholdId,
    allocatedLitres,
    distributionDate,
    responsibleStaffId,
    notes,
  } = req.body;

  if (!destinationBuildingId && !destinationHouseholdId) {
    throw new ApiError(400, 'Select a destination building or household');
  }

  if (destinationBuildingId) {
    const b = await Building.findOne({ _id: destinationBuildingId, organizationId: req.orgId });
    if (!b) throw new ApiError(404, 'Destination building not found');
  }
  if (destinationHouseholdId) {
    const h = await Household.findOne({ _id: destinationHouseholdId, organizationId: req.orgId });
    if (!h) throw new ApiError(404, 'Destination household not found');
  }
  if (responsibleStaffId) {
    const staff = await User.findOne({ _id: responsibleStaffId, organizationId: req.orgId });
    if (!staff) throw new ApiError(404, 'Staff member not found in your organization');
  }

  const { dist, tank } = await withTankLock(sourceTankId, async () =>
    runInTransaction(async (session) => {
      const tankDoc = await WaterTank.findOne({
        _id: sourceTankId,
        organizationId: req.orgId,
      }).session(session);
      if (!tankDoc) throw new ApiError(404, 'Source tank not found in your organization');
      if (tankDoc.status !== 'ACTIVE') {
        throw new ApiError(400, `Cannot allocate water from ${tankDoc.status.toLowerCase()} tank`);
      }

      const agg = WaterDistribution.aggregate([
        {
          $match: {
            organizationId: new mongoose.Types.ObjectId(req.orgId),
            sourceTankId: tankDoc._id,
            status: {
              $in: [
                DISTRIBUTION_STATUSES.PLANNED,
                DISTRIBUTION_STATUSES.APPROVED,
                DISTRIBUTION_STATUSES.IN_PROGRESS,
              ],
            },
          },
        },
        { $group: { _id: null, totalReserved: { $sum: '$allocatedLitres' } } },
      ]);
      if (session) agg.session(session);
      const pendingAgg = await agg;

      const reservedLitres = pendingAgg[0]?.totalReserved || 0;
      const availableForAllocation = Math.max(0, tankDoc.currentQuantityLitres - reservedLitres);

      if (allocatedLitres > availableForAllocation) {
        throw new ApiError(
          400,
          `Allocation (${allocatedLitres} L) exceeds available unreserved tank water (${availableForAllocation} L; tank has ${tankDoc.currentQuantityLitres} L with ${reservedLitres} L reserved).`
        );
      }

      const [createdDist] = await WaterDistribution.create(
        [
          {
            organizationId: req.orgId,
            distributionCode: genCode(),
            sourceTankId,
            destinationBuildingId: destinationBuildingId || null,
            destinationHouseholdId: destinationHouseholdId || null,
            allocatedLitres,
            distributedLitres: 0,
            distributionDate: new Date(distributionDate),
            responsibleStaffId: responsibleStaffId || req.user._id,
            status: DISTRIBUTION_STATUSES.PLANNED,
            notes,
            createdBy: req.user._id,
          },
        ],
        session ? { session } : {}
      );

      return { dist: createdDist, tank: tankDoc };
    })
  );

  await recordAudit({
    req,
    organizationId: req.orgId,
    action: 'WATER_ALLOCATION_CREATE',
    entityType: 'WaterDistribution',
    entityId: dist._id,
    summary: `Allocated ${allocatedLitres} L from ${tank.name} (${dist.distributionCode})`,
  });

  await notifyOrganizationRoles({
    organizationId: req.orgId,
    roles: [ROLES.ORG_ADMIN, ROLES.WATER_MANAGER],
    type: NOTIFICATION_TYPES.DISTRIBUTION_SCHEDULE,
    title: 'New Water Distribution Scheduled',
    message: `Distribution ${dist.distributionCode} (${allocatedLitres} L from ${tank.name}) scheduled.`,
    entityType: 'WaterDistribution',
    entityId: dist._id,
  });

  const populated = await WaterDistribution.findById(dist._id)
    .populate('sourceTankId', 'name tankCode')
    .populate('destinationBuildingId', 'name code')
    .populate('destinationHouseholdId', 'householdNumber')
    .populate('responsibleStaffId', 'name role');

  return sendSuccess(res, {
    statusCode: 201,
    message: 'Water distribution schedule created',
    data: populated,
  });
});

export const updateDistributionStatus = asyncHandler(async (req, res) => {
  const { status, distributedLitres, cancellationReason, notes } = req.body;

  const existingDist = await WaterDistribution.findOne({
    _id: req.params.id,
    organizationId: req.orgId,
  });
  if (!existingDist) throw new ApiError(404, 'Distribution record not found');

  const allowedPrevStatuses = Object.entries(VALID_TRANSITIONS)
    .filter(([, targets]) => targets.includes(status))
    .map(([from]) => from);

  if (!allowedPrevStatuses.includes(existingDist.status)) {
    throw new ApiError(
      400,
      `Invalid distribution status transition from ${existingDist.status} to ${status}`
    );
  }

  let updatedDist;

  if (status === DISTRIBUTION_STATUSES.CANCELLED) {
    if (!cancellationReason?.trim()) {
      throw new ApiError(400, 'Cancellation reason is required');
    }
    updatedDist = await WaterDistribution.findOneAndUpdate(
      {
        _id: req.params.id,
        organizationId: req.orgId,
        status: { $in: allowedPrevStatuses },
      },
      {
        $set: {
          status: DISTRIBUTION_STATUSES.CANCELLED,
          cancellationReason: cancellationReason.trim(),
          ...(notes !== undefined ? { notes } : {}),
        },
      },
      { new: true }
    );
    if (!updatedDist) {
      throw new ApiError(409, 'Distribution status changed concurrently; please refresh');
    }
  } else if (status === DISTRIBUTION_STATUSES.COMPLETED) {
    const qtyToDeduct =
      distributedLitres !== undefined ? Number(distributedLitres) : existingDist.allocatedLitres;
    if (!Number.isFinite(qtyToDeduct) || qtyToDeduct <= 0 || qtyToDeduct > existingDist.allocatedLitres) {
      throw new ApiError(
        400,
        `Distributed quantity (${qtyToDeduct} L) must be between 1 and allocated quantity (${existingDist.allocatedLitres} L)`
      );
    }

    updatedDist = await withTankLock(existingDist.sourceTankId, async () =>
      runInTransaction(async (session) => {
        // Claim transition atomically first so two concurrent COMPLETED calls cannot double-deduct
        const claimed = await WaterDistribution.findOneAndUpdate(
          {
            _id: req.params.id,
            organizationId: req.orgId,
            status: DISTRIBUTION_STATUSES.IN_PROGRESS,
          },
          {
            $set: {
              status: DISTRIBUTION_STATUSES.COMPLETED,
              distributedLitres: qtyToDeduct,
              ...(notes !== undefined ? { notes } : {}),
            },
          },
          { new: true, session }
        );

        if (!claimed) {
          throw new ApiError(409, 'Distribution status already transitioned or not IN_PROGRESS');
        }

        try {
          await adjustTankLevel({
            organizationId: req.orgId,
            tankId: claimed.sourceTankId,
            changeType: 'OUTFLOW',
            quantityLitres: qtyToDeduct,
            source: 'DISTRIBUTION',
            userId: req.user._id,
            notes: `Distribution ${claimed.distributionCode} completed`,
            session,
          });
        } catch (err) {
          // On standalone MongoDB (no tx rollback), revert the claimed status if tank deduction failed
          if (!session) {
            await WaterDistribution.findByIdAndUpdate(claimed._id, {
              $set: { status: DISTRIBUTION_STATUSES.IN_PROGRESS, distributedLitres: 0 },
            });
          }
          throw err;
        }

        return claimed;
      })
    );
  } else {
    updatedDist = await WaterDistribution.findOneAndUpdate(
      {
        _id: req.params.id,
        organizationId: req.orgId,
        status: { $in: allowedPrevStatuses },
      },
      {
        $set: {
          status,
          ...(notes !== undefined ? { notes } : {}),
        },
      },
      { new: true }
    );
    if (!updatedDist) {
      throw new ApiError(409, 'Distribution status changed concurrently; please refresh');
    }
  }

  await recordAudit({
    req,
    organizationId: req.orgId,
    action: 'WATER_DISTRIBUTION_STATUS',
    entityType: 'WaterDistribution',
    entityId: updatedDist._id,
    summary: `Distribution ${updatedDist.distributionCode} transitioned to ${updatedDist.status}`,
  });

  const populated = await WaterDistribution.findById(updatedDist._id)
    .populate('sourceTankId', 'name tankCode currentQuantityLitres')
    .populate('destinationBuildingId', 'name code')
    .populate('destinationHouseholdId', 'householdNumber')
    .populate('responsibleStaffId', 'name role');

  return sendSuccess(res, {
    message: `Distribution updated to ${updatedDist.status}`,
    data: populated,
  });
});
