import { READING_SOURCES } from '../config/constants.js';
import { MeterReading } from '../models/MeterReading.js';
import { Organization } from '../models/Organization.js';
import { WaterMeter } from '../models/WaterMeter.js';
import { ApiError } from '../utils/ApiError.js';

export const toCubicMetres = (value, unit = 'M3') => {
  const num = Number(value);
  if (Number.isNaN(num) || !Number.isFinite(num) || num < 0) {
    throw new ApiError(400, 'Reading value must be a non-negative number');
  }
  return unit === 'LITRES' ? Number((num / 1000).toFixed(4)) : Number(num.toFixed(4));
};

/**
 * Prevents double-counting building MAIN_BUILDING bulk meters alongside HOUSEHOLD/COMMON_AREA/INDUSTRIAL
 * sub-meters within the same building. Buildings with ONLY a MAIN_BUILDING meter still contribute.
 */
export const getPrimaryConsumptionMeterIds = async (organizationId) => {
  const meters = await WaterMeter.find({ organizationId }).select('_id buildingId meterType');
  const buildingsWithSubMeters = new Set(
    meters
      .filter((m) => m.buildingId && m.meterType !== 'MAIN_BUILDING')
      .map((m) => m.buildingId.toString())
  );
  return meters
    .filter(
      (m) =>
        m.meterType !== 'MAIN_BUILDING' ||
        !m.buildingId ||
        !buildingsWithSubMeters.has(m.buildingId.toString())
    )
    .map((m) => m._id);
};

// Hook registered by Phase 4 anomalyService without circular import issues
let anomalyCheckHook = null;
export const registerReadingAnomalyHook = (fn) => {
  anomalyCheckHook = fn;
};

/**
 * Single authoritative service for validating and recording a meter reading
 * regardless of source (MANUAL, CSV_IMPORT, SIMULATED).
 */
export const recordMeterReading = async ({
  organizationId,
  meterId,
  readingValue,
  unit = 'M3',
  recordedAt = new Date(),
  source = READING_SOURCES.MANUAL,
  isCorrection = false,
  correctionReason = '',
  notes = '',
  recordedBy = null,
  isDemoData = false,
}) => {
  const meter = await WaterMeter.findOne({ _id: meterId, organizationId });
  if (!meter) {
    throw new ApiError(404, 'Water meter not found in your organization');
  }
  if (meter.status !== 'ACTIVE' && !isCorrection) {
    throw new ApiError(400, `Cannot record reading on ${meter.status.toLowerCase()} meter`);
  }

  const readingDate = new Date(recordedAt);
  if (Number.isNaN(readingDate.getTime())) {
    throw new ApiError(400, 'Invalid reading timestamp');
  }

  const readingValueM3 = toCubicMetres(readingValue, unit);
  const currentEpoch = meter.replacementEpoch || 0;

  // Prevent duplicate readings for same meter, replacement epoch, and timestamp
  const duplicate = await MeterReading.findOne({
    organizationId,
    meterId: meter._id,
    recordedAt: readingDate,
  });
  if (duplicate) {
    throw new ApiError(
      409,
      `Duplicate reading already exists for meter ${meter.meterCode} at ${readingDate.toISOString()}`
    );
  }

  // Find chronological previous reading within the current physical meter epoch
  const epochFilter =
    currentEpoch === 0
      ? { $or: [{ replacementEpoch: 0 }, { replacementEpoch: { $exists: false } }] }
      : { replacementEpoch: currentEpoch };

  const prevReadingDoc = await MeterReading.findOne({
    organizationId,
    meterId: meter._id,
    ...epochFilter,
    recordedAt: { $lt: readingDate },
  }).sort({ recordedAt: -1 });

  const previousReadingM3 = prevReadingDoc
    ? prevReadingDoc.readingValueM3
    : meter.initialReadingM3;

  // Monotonic check unless authorized correction
  if (readingValueM3 < previousReadingM3 && !isCorrection) {
    throw new ApiError(
      400,
      `Reading (${readingValueM3} m³) cannot be lower than previous reading (${previousReadingM3} m³) without an authorized correction.`
    );
  }

  if (isCorrection && !correctionReason.trim()) {
    throw new ApiError(400, 'Correction reason is required for reading corrections');
  }

  // Ensure new reading doesn't clash with a later reading in same epoch unless correction
  const nextReadingDoc = await MeterReading.findOne({
    organizationId,
    meterId: meter._id,
    ...epochFilter,
    recordedAt: { $gt: readingDate },
  }).sort({ recordedAt: 1 });

  if (nextReadingDoc && readingValueM3 > nextReadingDoc.readingValueM3 && !isCorrection) {
    throw new ApiError(
      400,
      `Backdated reading (${readingValueM3} m³) exceeds subsequent reading (${nextReadingDoc.readingValueM3} m³)`
    );
  }

  const consumptionM3 =
    readingValueM3 >= previousReadingM3
      ? Number((readingValueM3 - previousReadingM3).toFixed(4))
      : 0;

  // Statistical high consumption check against meter's recent history
  let isFlaggedHigh = false;
  let flagReason = '';
  const recentHistory = await MeterReading.find({
    organizationId,
    meterId: meter._id,
    consumptionM3: { $gt: 0 },
  })
    .sort({ recordedAt: -1 })
    .limit(10)
    .select('consumptionM3');

  if (recentHistory.length >= 3 && consumptionM3 > 0) {
    const org = await Organization.findById(organizationId).select('settings');
    const multiplier = org?.settings?.anomalyThresholds?.suddenSpikeMultiplier || 2.0;
    const avg =
      recentHistory.reduce((sum, r) => sum + r.consumptionM3, 0) / recentHistory.length;
    if (avg > 0 && consumptionM3 > avg * multiplier) {
      isFlaggedHigh = true;
      flagReason = `Consumption (${consumptionM3} m³) exceeded ${multiplier}x historical average (${avg.toFixed(2)} m³)`;
    }
  }

  const created = await MeterReading.create({
    organizationId,
    meterId: meter._id,
    buildingId: meter.buildingId,
    householdId: meter.householdId,
    previousReadingM3,
    readingValueM3,
    consumptionM3,
    enteredValue: Number(readingValue),
    enteredUnit: unit,
    recordedAt: readingDate,
    source,
    isCorrection,
    correctionReason,
    isFlaggedHigh,
    flagReason,
    recordedBy,
    replacementEpoch: currentEpoch,
    meterSerialNumber: meter.serialNumber,
    notes,
    isDemoData,
  });

  // Recalculate downstream reading if a correction/backdated reading was inserted earlier
  if (nextReadingDoc && isCorrection) {
    nextReadingDoc.previousReadingM3 = readingValueM3;
    nextReadingDoc.consumptionM3 =
      nextReadingDoc.readingValueM3 >= readingValueM3
        ? Number((nextReadingDoc.readingValueM3 - readingValueM3).toFixed(4))
        : 0;
    await nextReadingDoc.save();
  }

  // Update meter currentReadingM3 if this reading is latest in current epoch
  if (!nextReadingDoc) {
    meter.currentReadingM3 = readingValueM3;
    meter.lastReadingAt = readingDate;
    await meter.save();
  }

  // Trigger anomaly evaluation hook if registered
  if (anomalyCheckHook) {
    try {
      await anomalyCheckHook({ reading: created, meter });
    } catch (err) {
      console.error('[Anomaly Hook Error]', err.message);
    }
  }

  return created;
};
