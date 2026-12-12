import { runInTransaction } from '../config/db.js';
import { Building } from '../models/Building.js';
import { TankReading } from '../models/TankReading.js';
import { WaterTank } from '../models/WaterTank.js';
import { recordAudit } from '../services/auditService.js';
import { adjustTankLevel, evaluateTankAlerts } from '../services/tankService.js';
import { ApiError } from '../utils/ApiError.js';
import { sendSuccess } from '../utils/ApiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import {
  buildPaginationMeta,
  ensureString,
  escapeRegex,
  parsePagination,
} from '../utils/pagination.js';

export const listTanks = asyncHandler(async (req, res) => {
  const { page, limit, skip, sort } = parsePagination(req.query, ['name', 'tankCode', 'tankType', 'status', 'currentQuantityLitres']);
  const filter = { organizationId: req.orgId };
  const tankType = ensureString(req.query.tankType);
  const status = ensureString(req.query.status);
  const search = escapeRegex(req.query.search);
  if (tankType) filter.tankType = tankType;
  if (status) filter.status = status;
  if (search) {
    filter.$or = [
      { name: { $regex: search, $options: 'i' } },
      { tankCode: { $regex: search, $options: 'i' } },
    ];
  }

  const [tanks, total] = await Promise.all([
    WaterTank.find(filter)
      .populate('buildingId', 'name code')
      .sort(sort)
      .skip(skip)
      .limit(limit),
    WaterTank.countDocuments(filter),
  ]);

  const allOrgTanks = await WaterTank.find({ organizationId: req.orgId, status: 'ACTIVE' }).select(
    'capacityLitres currentQuantityLitres minThresholdLitres maxThresholdLitres'
  );
  const summary = allOrgTanks.reduce(
    (acc, t) => {
      acc.totalCapacityLitres += t.capacityLitres;
      acc.totalAvailableLitres += t.currentQuantityLitres;
      if (t.currentQuantityLitres <= t.minThresholdLitres) acc.lowTanks += 1;
      if (t.currentQuantityLitres >= t.maxThresholdLitres) acc.overflowRiskTanks += 1;
      return acc;
    },
    { totalCapacityLitres: 0, totalAvailableLitres: 0, lowTanks: 0, overflowRiskTanks: 0 }
  );
  summary.overallUtilizationPercent =
    summary.totalCapacityLitres > 0
      ? Number(((summary.totalAvailableLitres / summary.totalCapacityLitres) * 100).toFixed(2))
      : 0;

  return sendSuccess(res, {
    message: 'Water tanks fetched',
    data: { tanks, summary },
    meta: buildPaginationMeta({ total, page, limit }),
  });
});

export const createTank = asyncHandler(async (req, res) => {
  const payload = req.body;
  if (payload.currentQuantityLitres > payload.capacityLitres) {
    throw new ApiError(400, 'Current quantity cannot exceed tank capacity');
  }
  if (payload.maxThresholdLitres > payload.capacityLitres) {
    throw new ApiError(400, 'Maximum threshold cannot exceed tank capacity');
  }
  if (payload.minThresholdLitres >= payload.maxThresholdLitres) {
    throw new ApiError(400, 'Minimum threshold must be less than maximum threshold');
  }

  if (payload.buildingId) {
    const b = await Building.findOne({ _id: payload.buildingId, organizationId: req.orgId });
    if (!b) throw new ApiError(404, 'Building not found in your organization');
  }

  const tank = await WaterTank.create({
    ...payload,
    organizationId: req.orgId,
    buildingId: payload.buildingId || null,
    lastUpdatedAt: new Date(),
  });

  if (tank.currentQuantityLitres > 0) {
    await TankReading.create({
      organizationId: req.orgId,
      tankId: tank._id,
      changeType: 'MANUAL_SET',
      previousQuantityLitres: 0,
      deltaLitres: tank.currentQuantityLitres,
      newQuantityLitres: tank.currentQuantityLitres,
      source: 'MANUAL',
      recordedBy: req.user._id,
      notes: 'Initial tank registration',
    });
  }

  await evaluateTankAlerts({
    organizationId: req.orgId,
    tank,
    prevQty: 0,
    newQty: tank.currentQuantityLitres,
    changeType: 'MANUAL_SET',
    alertSource: 'ACTUAL',
  });

  await recordAudit({
    req,
    organizationId: req.orgId,
    action: 'TANK_CREATE',
    entityType: 'WaterTank',
    entityId: tank._id,
    summary: `Registered tank ${tank.name} (${tank.capacityLitres} L capacity)`,
  });

  const populated = await WaterTank.findById(tank._id).populate('buildingId', 'name code');
  return sendSuccess(res, {
    statusCode: 201,
    message: 'Water tank created successfully',
    data: populated,
  });
});

export const updateTank = asyncHandler(async (req, res) => {
  const tank = await WaterTank.findOne({ _id: req.params.id, organizationId: req.orgId });
  if (!tank) throw new ApiError(404, 'Water tank not found');

  if (req.body.buildingId) {
    const b = await Building.findOne({ _id: req.body.buildingId, organizationId: req.orgId });
    if (!b) throw new ApiError(404, 'Building not found in your organization');
  }

  const allowed = [
    'name',
    'buildingId',
    'tankType',
    'capacityLitres',
    'minThresholdLitres',
    'maxThresholdLitres',
    'location',
    'status',
  ];
  for (const k of allowed) {
    if (req.body[k] !== undefined) tank[k] = req.body[k];
  }
  if (tank.currentQuantityLitres > tank.capacityLitres) {
    throw new ApiError(400, 'Capacity cannot be reduced below current stored quantity');
  }
  if (tank.maxThresholdLitres > tank.capacityLitres) {
    throw new ApiError(400, 'Maximum threshold cannot exceed tank capacity');
  }
  if (tank.minThresholdLitres >= tank.maxThresholdLitres) {
    throw new ApiError(400, 'Minimum threshold must be less than maximum threshold');
  }
  await tank.save();

  await recordAudit({
    req,
    organizationId: req.orgId,
    action: 'TANK_UPDATE',
    entityType: 'WaterTank',
    entityId: tank._id,
    summary: `Updated tank ${tank.name}`,
  });

  return sendSuccess(res, { message: 'Tank updated successfully', data: tank });
});

export const recordTankAdjustment = asyncHandler(async (req, res) => {
  const { changeType, quantityLitres, notes } = req.body;

  const result = await runInTransaction(async (session) =>
    adjustTankLevel({
      organizationId: req.orgId,
      tankId: req.params.id,
      changeType,
      quantityLitres,
      source: 'MANUAL',
      userId: req.user._id,
      notes,
      session,
    })
  );

  await recordAudit({
    req,
    organizationId: req.orgId,
    action: `TANK_${changeType}`,
    entityType: 'WaterTank',
    entityId: result.tank._id,
    summary: `${changeType} of ${quantityLitres} L on ${result.tank.name} -> ${result.tank.currentQuantityLitres} L`,
  });

  return sendSuccess(res, {
    message: 'Tank level updated successfully',
    data: result,
  });
});

export const getTankHistory = asyncHandler(async (req, res) => {
  const tank = await WaterTank.findOne({ _id: req.params.id, organizationId: req.orgId }).populate(
    'buildingId',
    'name code'
  );
  if (!tank) throw new ApiError(404, 'Water tank not found');

  const history = await TankReading.find({
    organizationId: req.orgId,
    tankId: tank._id,
  })
    .populate('recordedBy', 'name role')
    .sort({ recordedAt: -1 })
    .limit(50);

  return sendSuccess(res, {
    message: 'Tank history retrieved',
    data: { tank, history },
  });
});
