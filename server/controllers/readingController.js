import Papa from 'papaparse';
import { READING_SOURCES, ROLES } from '../config/constants.js';
import { Household } from '../models/Household.js';
import { MeterReading } from '../models/MeterReading.js';
import { WaterMeter } from '../models/WaterMeter.js';
import { recordAudit } from '../services/auditService.js';
import { recordMeterReading } from '../services/readingService.js';
import { ApiError } from '../utils/ApiError.js';
import { sendSuccess } from '../utils/ApiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { buildPaginationMeta, parsePagination } from '../utils/pagination.js';

export const listReadings = asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePagination(req.query);
  const filter = { organizationId: req.orgId };

  if (req.user.role === ROLES.RESIDENT) {
    const myHouseholds = await Household.find({
      organizationId: req.orgId,
      residentUserId: req.user._id,
    }).select('_id');
    const hIds = myHouseholds.map((h) => h._id);
    const meters = hIds.length
      ? await WaterMeter.find({ organizationId: req.orgId, householdId: { $in: hIds } }).select('_id')
      : [];
    const mIds = meters.map((m) => m._id);
    filter.$or = [
      { householdId: { $in: hIds } },
      ...(mIds.length ? [{ meterId: { $in: mIds }, householdId: { $in: [...hIds, null] } }] : []),
    ];
  } else {
    if (req.query.meterId) filter.meterId = req.query.meterId;
    if (req.query.buildingId) filter.buildingId = req.query.buildingId;
    if (req.query.householdId) filter.householdId = req.query.householdId;
  }

  if (req.query.source) filter.source = req.query.source;
  if (req.query.flaggedOnly === 'true') filter.isFlaggedHigh = true;
  if (req.query.startDate || req.query.endDate) {
    filter.recordedAt = {};
    if (req.query.startDate) filter.recordedAt.$gte = new Date(req.query.startDate);
    if (req.query.endDate) filter.recordedAt.$lte = new Date(req.query.endDate);
  }

  const [readings, total] = await Promise.all([
    MeterReading.find(filter)
      .populate('meterId', 'meterCode serialNumber meterType')
      .populate('buildingId', 'name code')
      .populate('householdId', 'householdNumber floor')
      .populate('recordedBy', 'name role')
      .sort({ recordedAt: -1 })
      .skip(skip)
      .limit(limit),
    MeterReading.countDocuments(filter),
  ]);

  return sendSuccess(res, {
    message: 'Meter readings fetched',
    data: readings,
    meta: buildPaginationMeta({ total, page, limit }),
  });
});

export const submitReading = asyncHandler(async (req, res) => {
  const { meterId, readingValue, unit, recordedAt, isCorrection, correctionReason, notes } = req.body;

  if (isCorrection && ![ROLES.ORG_ADMIN, ROLES.WATER_MANAGER].includes(req.user.role)) {
    throw new ApiError(403, 'Only Organization Admin or Water Manager can submit reading corrections');
  }

  const created = await recordMeterReading({
    organizationId: req.orgId,
    meterId,
    readingValue,
    unit,
    recordedAt: recordedAt || new Date(),
    source: READING_SOURCES.MANUAL,
    isCorrection,
    correctionReason,
    notes,
    recordedBy: req.user._id,
  });

  await recordAudit({
    req,
    organizationId: req.orgId,
    action: isCorrection ? 'READING_CORRECTION' : 'READING_SUBMIT',
    entityType: 'MeterReading',
    entityId: created._id,
    summary: `${isCorrection ? 'Corrected' : 'Recorded'} meter reading ${created.readingValueM3} m³ (usage ${created.consumptionM3} m³)`,
  });

  const populated = await MeterReading.findById(created._id)
    .populate('meterId', 'meterCode meterType')
    .populate('buildingId', 'name code')
    .populate('householdId', 'householdNumber');

  return sendSuccess(res, {
    statusCode: 201,
    message: 'Meter reading recorded successfully',
    data: populated,
  });
});

export const importReadingsCsv = asyncHandler(async (req, res) => {
  if (!req.file) {
    throw new ApiError(400, 'CSV file is required');
  }

  const csvText = req.file.buffer.toString('utf8');
  const parsed = Papa.parse(csvText, {
    header: true,
    skipEmptyLines: true,
    transformHeader: (h) => h.trim(),
  });

  if (parsed.errors?.length && !parsed.data?.length) {
    throw new ApiError(400, 'Unable to parse CSV file');
  }

  const meters = await WaterMeter.find({ organizationId: req.orgId }).select('_id meterCode');
  const meterByCode = Object.fromEntries(meters.map((m) => [m.meterCode.toUpperCase(), m._id]));

  const results = { imported: 0, failed: 0, errors: [] };

  // Sort rows chronologically by recordedAt so consecutive readings in one CSV validate sequentially
  const rows = [...(parsed.data || [])].sort(
    (a, b) => new Date(a.recordedAt || Date.now()) - new Date(b.recordedAt || Date.now())
  );

  for (let i = 0; i < rows.length; i += 1) {
    const row = rows[i];
    const meterCode = (row.meterCode || '').trim().toUpperCase();
    const meterId = meterByCode[meterCode];

    if (!meterId) {
      results.failed += 1;
      results.errors.push({ row: i + 2, meterCode, error: 'Meter code not found in organization' });
      continue;
    }

    try {
      await recordMeterReading({
        organizationId: req.orgId,
        meterId,
        readingValue: Number(row.readingValue),
        unit: (row.unit || 'M3').trim().toUpperCase() === 'LITRES' ? 'LITRES' : 'M3',
        recordedAt: row.recordedAt ? new Date(row.recordedAt) : new Date(),
        source: READING_SOURCES.CSV_IMPORT,
        notes: row.notes || 'Imported via CSV',
        recordedBy: req.user._id,
      });
      results.imported += 1;
    } catch (err) {
      results.failed += 1;
      results.errors.push({ row: i + 2, meterCode, error: err.message });
    }
  }

  await recordAudit({
    req,
    organizationId: req.orgId,
    action: 'READING_CSV_IMPORT',
    entityType: 'MeterReading',
    summary: `CSV import completed: ${results.imported} imported, ${results.failed} failed`,
  });

  return sendSuccess(res, {
    statusCode: results.imported > 0 ? 201 : 400,
    message: `CSV import processed (${results.imported} imported, ${results.failed} failed)`,
    data: results,
  });
});
