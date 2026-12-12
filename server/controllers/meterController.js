import { ROLES } from '../config/constants.js';
import { Building } from '../models/Building.js';
import { Household } from '../models/Household.js';
import { MeterReading } from '../models/MeterReading.js';
import { WaterMeter } from '../models/WaterMeter.js';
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
import { recordMeterReading, toCubicMetres } from '../services/readingService.js';

export const listMeters = asyncHandler(async (req, res) => {
  const { page, limit, skip, sort } = parsePagination(req.query, ['meterCode', 'serialNumber', 'meterType', 'status', 'currentReadingM3']);
  const filter = { organizationId: req.orgId };

  if (req.user.role === ROLES.RESIDENT) {
    const myHouseholds = await Household.find({
      organizationId: req.orgId,
      residentUserId: req.user._id,
    }).select('_id');
    filter.householdId = { $in: myHouseholds.map((h) => h._id) };
  } else {
    const meterType = ensureString(req.query.meterType);
    const buildingId = ensureString(req.query.buildingId);
    const householdId = ensureString(req.query.householdId);
    const status = ensureString(req.query.status);
    const search = escapeRegex(req.query.search);

    if (meterType) filter.meterType = meterType;
    if (buildingId) {
      if (!isValidObjectId(buildingId)) throw new ApiError(400, 'Invalid buildingId');
      filter.buildingId = buildingId;
    }
    if (householdId) {
      if (!isValidObjectId(householdId)) throw new ApiError(400, 'Invalid householdId');
      filter.householdId = householdId;
    }
    if (status) filter.status = status;
    if (search) {
      filter.$or = [
        { meterCode: { $regex: search, $options: 'i' } },
        { serialNumber: { $regex: search, $options: 'i' } },
        { locationDescription: { $regex: search, $options: 'i' } },
      ];
    }
  }

  const [meters, total] = await Promise.all([
    WaterMeter.find(filter)
      .populate('buildingId', 'name code')
      .populate('householdId', 'householdNumber floor')
      .sort(sort)
      .skip(skip)
      .limit(limit),
    WaterMeter.countDocuments(filter),
  ]);

  return sendSuccess(res, {
    message: 'Water meters fetched',
    data: meters,
    meta: buildPaginationMeta({ total, page, limit }),
  });
});

export const getMeterDetails = asyncHandler(async (req, res) => {
  const meter = await WaterMeter.findOne({ _id: req.params.id, organizationId: req.orgId })
    .populate('buildingId', 'name code')
    .populate('householdId', 'householdNumber floor residentUserId');
  if (!meter) {
    throw new ApiError(404, 'Water meter not found');
  }

  if (req.user.role === ROLES.RESIDENT) {
    if (
      !meter.householdId ||
      meter.householdId.residentUserId?.toString() !== req.user._id.toString()
    ) {
      throw new ApiError(403, 'Access denied to this meter');
    }
  }

  const readings = await MeterReading.find({
    organizationId: req.orgId,
    meterId: meter._id,
  })
    .sort({ recordedAt: -1 })
    .limit(30)
    .populate('recordedBy', 'name role');

  return sendSuccess(res, {
    message: 'Water meter details retrieved',
    data: { meter, readings },
  });
});

export const createMeter = asyncHandler(async (req, res) => {
  const {
    meterCode,
    serialNumber,
    meterType,
    buildingId,
    householdId,
    installationDate,
    locationDescription,
    initialReading,
    unit,
    status,
  } = req.body;

  if (buildingId) {
    const b = await Building.findOne({ _id: buildingId, organizationId: req.orgId });
    if (!b) throw new ApiError(404, 'Building not found in your organization');
  }
  if (householdId) {
    const h = await Household.findOne({ _id: householdId, organizationId: req.orgId });
    if (!h) throw new ApiError(404, 'Household not found in your organization');
  }

  const initialReadingM3 = toCubicMetres(initialReading || 0, unit);

  const meter = await WaterMeter.create({
    organizationId: req.orgId,
    meterCode,
    serialNumber,
    meterType,
    buildingId: buildingId || null,
    householdId: householdId || null,
    installationDate: installationDate || new Date(),
    locationDescription,
    initialReadingM3,
    currentReadingM3: initialReadingM3,
    unit,
    status: status || 'ACTIVE',
  });

  await recordAudit({
    req,
    organizationId: req.orgId,
    action: 'METER_REGISTER',
    entityType: 'WaterMeter',
    entityId: meter._id,
    summary: `Registered ${meterType} meter ${meter.meterCode} (${meter.serialNumber})`,
  });

  const populated = await WaterMeter.findById(meter._id)
    .populate('buildingId', 'name code')
    .populate('householdId', 'householdNumber floor');

  return sendSuccess(res, {
    statusCode: 201,
    message: 'Meter created successfully',
    data: populated,
  });
});

export const updateMeter = asyncHandler(async (req, res) => {
  const meter = await WaterMeter.findOne({ _id: req.params.id, organizationId: req.orgId });
  if (!meter) {
    throw new ApiError(404, 'Water meter not found');
  }

  if (req.body.buildingId) {
    const b = await Building.findOne({ _id: req.body.buildingId, organizationId: req.orgId });
    if (!b) throw new ApiError(404, 'Building not found in your organization');
  }
  if (req.body.householdId) {
    const h = await Household.findOne({ _id: req.body.householdId, organizationId: req.orgId });
    if (!h) throw new ApiError(404, 'Household not found in your organization');
  }

  const fields = ['meterType', 'buildingId', 'householdId', 'locationDescription', 'unit', 'status'];
  for (const k of fields) {
    if (req.body[k] !== undefined) {
      meter[k] = req.body[k];
    }
  }
  await meter.save();

  await recordAudit({
    req,
    organizationId: req.orgId,
    action: 'METER_UPDATE',
    entityType: 'WaterMeter',
    entityId: meter._id,
    summary: `Updated meter ${meter.meterCode} (status=${meter.status})`,
  });

  return sendSuccess(res, {
    message: 'Water meter updated successfully',
    data: meter,
  });
});

export const replaceMeter = asyncHandler(async (req, res) => {
  const meter = await WaterMeter.findOne({ _id: req.params.id, organizationId: req.orgId });
  if (!meter) {
    throw new ApiError(404, 'Water meter not found');
  }

  const { newSerialNumber, finalOldReadingM3, initialNewReadingM3, reason } = req.body;

  if (finalOldReadingM3 < meter.currentReadingM3) {
    throw new ApiError(
      400,
      `Final old meter reading (${finalOldReadingM3} m³) cannot be lower than last recorded reading (${meter.currentReadingM3} m³)`
    );
  }

  // Record unbilled/final consumption from the old physical meter before starting the new epoch
  if (finalOldReadingM3 > meter.currentReadingM3) {
    await recordMeterReading({
      organizationId: req.orgId,
      meterId: meter._id,
      readingValue: finalOldReadingM3,
      unit: 'M3',
      recordedAt: new Date(),
      source: 'MANUAL',
      notes: `Final reading before meter replacement (${meter.serialNumber} -> ${newSerialNumber}): ${reason}`,
      recordedBy: req.user._id,
    });
  }

  const refreshedMeter = await WaterMeter.findById(meter._id);
  refreshedMeter.replacementHistory.push({
    oldSerialNumber: refreshedMeter.serialNumber,
    newSerialNumber,
    finalOldReadingM3,
    initialNewReadingM3,
    reason,
    replacedBy: req.user._id,
    replacedAt: new Date(),
  });

  refreshedMeter.serialNumber = newSerialNumber;
  refreshedMeter.replacementEpoch = (refreshedMeter.replacementEpoch || 0) + 1;
  refreshedMeter.initialReadingM3 = initialNewReadingM3;
  refreshedMeter.currentReadingM3 = initialNewReadingM3;
  refreshedMeter.lastReadingAt = null;
  refreshedMeter.status = 'ACTIVE';
  await refreshedMeter.save();

  await recordAudit({
    req,
    organizationId: req.orgId,
    action: 'METER_REPLACE',
    entityType: 'WaterMeter',
    entityId: refreshedMeter._id,
    summary: `Replaced meter ${refreshedMeter.meterCode} serial -> ${newSerialNumber} (${reason})`,
  });

  return sendSuccess(res, {
    message: 'Meter replacement recorded successfully',
    data: refreshedMeter,
  });
});
