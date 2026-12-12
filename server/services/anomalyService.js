import crypto from 'crypto';
import mongoose from 'mongoose';
import { ALERT_SEVERITIES, NOTIFICATION_TYPES, ROLES } from '../config/constants.js';
import { Building } from '../models/Building.js';
import { LeakageAlert } from '../models/LeakageAlert.js';
import { MeterReading } from '../models/MeterReading.js';
import { Organization } from '../models/Organization.js';
import { WaterMeter } from '../models/WaterMeter.js';
import { notifyOrganizationRoles } from './notificationService.js';
import { registerReadingAnomalyHook } from './readingService.js';

const genAlertCode = () => `ALT-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;

const getHourInTimeZone = (date, timeZone = 'Asia/Kolkata') => {
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      hour: 'numeric',
      hour12: false,
      timeZone,
    }).formatToParts(date);
    const hourPart = parts.find((p) => p.type === 'hour');
    const hr = parseInt(hourPart?.value || '0', 10);
    return hr === 24 ? 0 : hr;
  } catch {
    return date.getUTCHours();
  }
};

const createAlertIfNotDuplicate = async ({
  organizationId,
  category,
  buildingId = null,
  householdId = null,
  meterId = null,
  tankId = null,
  detectedValue,
  expectedValue,
  unit = 'm³',
  severity,
  explanation,
  recommendedAction,
  source = 'ACTUAL',
  isDemoData = false,
}) => {
  const twelveHoursAgo = new Date(Date.now() - 12 * 60 * 60 * 1000);
  const twentyFourHoursAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);

  // Prevent recreating active alerts OR recently dismissed false positives
  const existing = await LeakageAlert.findOne({
    organizationId,
    category,
    meterId,
    buildingId,
    $or: [
      {
        status: { $in: ['NEW', 'ACKNOWLEDGED', 'INVESTIGATING'] },
        detectedAt: { $gte: twelveHoursAgo },
      },
      {
        status: 'DISMISSED',
        updatedAt: { $gte: twentyFourHoursAgo },
      },
    ],
  });
  if (existing) return null;

  const alert = await LeakageAlert.create({
    organizationId,
    alertCode: genAlertCode(),
    category,
    buildingId,
    householdId,
    meterId,
    tankId,
    detectedValue: Number(detectedValue.toFixed(2)),
    expectedValue: Number(expectedValue.toFixed(2)),
    unit,
    severity,
    explanation,
    recommendedAction,
    source,
    isDemoData,
  });

  await notifyOrganizationRoles({
    organizationId,
    roles: [ROLES.ORG_ADMIN, ROLES.WATER_MANAGER],
    type: NOTIFICATION_TYPES.UNUSUAL_CONSUMPTION,
    title: `Water Anomaly Detected (${severity})`,
    message: explanation,
    entityType: 'LeakageAlert',
    entityId: alert._id,
    severity: severity === ALERT_SEVERITIES.CRITICAL ? 'CRITICAL' : 'WARNING',
  });

  return alert;
};

/**
 * Evaluates a newly recorded meter reading for:
 * 1. Sudden consumption increase
 * 2. Continuous consumption across consecutive short intervals
 * 3. Night-time consumption anomaly (using configured org timezone & interval resolution <= 6 hours)
 */
export const evaluateReadingAnomalies = async ({ reading, meter }) => {
  const organizationId = reading.organizationId;
  const org = await Organization.findById(organizationId).select('settings');
  const thresholds = org?.settings?.anomalyThresholds || {};
  const spikeMultiplier = thresholds.suddenSpikeMultiplier || 2.0;
  const nightRatioThreshold = thresholds.nightUsageRatioThreshold || 0.4;
  const timeZone = org?.settings?.timezone || 'Asia/Kolkata';

  const createdAlerts = [];
  const epochFilter =
    (meter.replacementEpoch || 0) === 0
      ? { $or: [{ replacementEpoch: 0 }, { replacementEpoch: { $exists: false } }] }
      : { replacementEpoch: meter.replacementEpoch };

  // Fetch up to 12 previous readings for this meter's physical epoch
  const priorReadings = await MeterReading.find({
    organizationId,
    meterId: meter._id,
    ...epochFilter,
    recordedAt: { $lt: reading.recordedAt },
  })
    .sort({ recordedAt: -1 })
    .limit(12);

  // 1. Sudden consumption increase
  const positivePrior = priorReadings.filter((r) => r.consumptionM3 > 0);
  if (positivePrior.length >= 3 && reading.consumptionM3 > 0) {
    const avg =
      positivePrior.reduce((s, r) => s + r.consumptionM3, 0) / positivePrior.length;
    if (avg > 0 && reading.consumptionM3 >= avg * spikeMultiplier) {
      const ratio = reading.consumptionM3 / avg;
      const severity =
        ratio >= spikeMultiplier * 2
          ? ALERT_SEVERITIES.CRITICAL
          : ratio >= spikeMultiplier * 1.3
          ? ALERT_SEVERITIES.HIGH
          : ALERT_SEVERITIES.MEDIUM;

      const alert = await createAlertIfNotDuplicate({
        organizationId,
        category: 'SUDDEN_CONSUMPTION_INCREASE',
        buildingId: meter.buildingId,
        householdId: meter.householdId,
        meterId: meter._id,
        detectedValue: reading.consumptionM3,
        expectedValue: avg,
        unit: 'm³',
        severity,
        explanation: `Unusual usage spike on meter ${meter.meterCode}: ${reading.consumptionM3.toFixed(2)} m³ vs historical average ${avg.toFixed(2)} m³ (${ratio.toFixed(1)}x). Note: anomaly indicates potential leakage or high usage, requiring physical inspection.`,
        recommendedAction: 'Inspect household fixtures, toilet flush valves, and supply lines for hidden leaks.',
        source: reading.source === 'SIMULATED' ? 'SIMULATED' : 'ACTUAL',
        isDemoData: reading.isDemoData,
      });
      if (alert) createdAlerts.push(alert);
    }
  }

  // 2. Continuous consumption across >= 4 consecutive intervals (<= 8 hours apart each)
  if (priorReadings.length >= 3 && reading.consumptionM3 > 0) {
    const sequence = [reading, ...priorReadings.slice(0, 3)];
    let isShortIntervalChain = true;
    for (let i = 0; i < sequence.length - 1; i += 1) {
      const diffHrs =
        (new Date(sequence[i].recordedAt) - new Date(sequence[i + 1].recordedAt)) /
        (1000 * 60 * 60);
      if (diffHrs <= 0 || diffHrs > 8 || sequence[i + 1].consumptionM3 <= 0) {
        isShortIntervalChain = false;
        break;
      }
    }

    if (isShortIntervalChain) {
      const totalSeqM3 = sequence.reduce((s, r) => s + r.consumptionM3, 0);
      const alert = await createAlertIfNotDuplicate({
        organizationId,
        category: 'CONTINUOUS_CONSUMPTION',
        buildingId: meter.buildingId,
        householdId: meter.householdId,
        meterId: meter._id,
        detectedValue: totalSeqM3,
        expectedValue: 0,
        unit: 'm³',
        severity: ALERT_SEVERITIES.MEDIUM,
        explanation: `Continuous uninterrupted flow detected across 4 consecutive intervals on meter ${meter.meterCode} totaling ${totalSeqM3.toFixed(2)} m³. Requires inspection to rule out slow continuous leakage.`,
        recommendedAction: 'Check for continuously running taps, float valves, or underground line seepage.',
        source: reading.source === 'SIMULATED' ? 'SIMULATED' : 'ACTUAL',
        isDemoData: reading.isDemoData,
      });
      if (alert) createdAlerts.push(alert);
    }
  }

  // 3. Night-time consumption (00:00 - 05:00 local/org time) when interval resolution <= 6 hours
  const recDate = new Date(reading.recordedAt);
  const hour = getHourInTimeZone(recDate, timeZone);
  if (hour >= 0 && hour <= 5 && priorReadings.length >= 1 && reading.consumptionM3 > 0) {
    const gapHrs = (recDate - new Date(priorReadings[0].recordedAt)) / (1000 * 60 * 60);
    if (gapHrs > 0 && gapHrs <= 6) {
      const dayStart = new Date(recDate.getTime() - 24 * 60 * 60 * 1000);
      const dayReadings = await MeterReading.find({
        organizationId,
        meterId: meter._id,
        recordedAt: { $gte: dayStart, $lte: recDate },
      });
      const dayTotal = dayReadings.reduce((s, r) => s + r.consumptionM3, 0);
      if (dayTotal > 0 && reading.consumptionM3 / dayTotal >= nightRatioThreshold && reading.consumptionM3 >= 0.3) {
        const alert = await createAlertIfNotDuplicate({
          organizationId,
          category: 'NIGHT_TIME_CONSUMPTION',
          buildingId: meter.buildingId,
          householdId: meter.householdId,
          meterId: meter._id,
          detectedValue: reading.consumptionM3,
          expectedValue: dayTotal * nightRatioThreshold,
          unit: 'm³',
          severity: ALERT_SEVERITIES.HIGH,
          explanation: `Elevated overnight consumption (${reading.consumptionM3.toFixed(2)} m³ between 00:00-05:00) on meter ${meter.meterCode}. Night usage accounts for ${((reading.consumptionM3 / dayTotal) * 100).toFixed(0)}% of 24h usage.`,
          recommendedAction: 'Verify whether irrigation/tank fill was scheduled or inspect for overnight pipe leakage.',
          source: reading.source === 'SIMULATED' ? 'SIMULATED' : 'ACTUAL',
          isDemoData: reading.isDemoData,
        });
        if (alert) createdAlerts.push(alert);
      }
    }
  }

  return createdAlerts;
};

/**
 * 4. Building-level water imbalance scan:
 * Compares MAIN_BUILDING meter consumption vs sum of HOUSEHOLD + COMMON_AREA + INDUSTRIAL meters.
 * Supports { dryRun: true } for read-only analytics requests without DB mutations.
 */
export const scanBuildingWaterImbalance = async (organizationId, days = 7, { dryRun = false } = {}) => {
  const org = await Organization.findById(organizationId).select('settings');
  const thresholdPct = org?.settings?.anomalyThresholds?.buildingImbalancePercent || 15;
  const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
  const orgObjectId = new mongoose.Types.ObjectId(organizationId);

  const [buildings, allMeters] = await Promise.all([
    Building.find({ organizationId, status: 'ACTIVE' }).select('_id name'),
    WaterMeter.find({ organizationId, status: 'ACTIVE', buildingId: { $ne: null } }).select(
      '_id buildingId meterType'
    ),
  ]);

  const generatedAlerts = [];
  const buildingImbalances = [];

  for (const building of buildings) {
    const meters = allMeters.filter((m) => m.buildingId?.toString() === building._id.toString());
    const mainIds = meters.filter((m) => m.meterType === 'MAIN_BUILDING').map((m) => m._id);
    const subIds = meters
      .filter((m) => ['HOUSEHOLD', 'COMMON_AREA', 'INDUSTRIAL'].includes(m.meterType))
      .map((m) => m._id);

    if (!mainIds.length || !subIds.length) continue;

    const [mainAgg, subAgg] = await Promise.all([
      MeterReading.aggregate([
        {
          $match: {
            organizationId: orgObjectId,
            meterId: { $in: mainIds },
            recordedAt: { $gte: since },
          },
        },
        { $group: { _id: null, total: { $sum: '$consumptionM3' } } },
      ]),
      MeterReading.aggregate([
        {
          $match: {
            organizationId: orgObjectId,
            meterId: { $in: subIds },
            recordedAt: { $gte: since },
          },
        },
        { $group: { _id: null, total: { $sum: '$consumptionM3' } } },
      ]),
    ]);

    const mainTotal = mainAgg[0]?.total || 0;
    const subTotal = subAgg[0]?.total || 0;
    if (mainTotal <= 0) continue;

    const diff = mainTotal - subTotal;
    const imbalancePct = (diff / mainTotal) * 100;

    buildingImbalances.push({
      buildingId: building._id,
      buildingName: building.name,
      mainTotalM3: Number(mainTotal.toFixed(2)),
      subTotalM3: Number(subTotal.toFixed(2)),
      unaccountedM3: Number(Math.max(0, diff).toFixed(2)),
      imbalancePercent: Number(imbalancePct.toFixed(2)),
    });

    if (!dryRun && diff > 0 && imbalancePct >= thresholdPct) {
      const severity =
        imbalancePct >= thresholdPct * 2
          ? ALERT_SEVERITIES.CRITICAL
          : imbalancePct >= thresholdPct * 1.4
          ? ALERT_SEVERITIES.HIGH
          : ALERT_SEVERITIES.MEDIUM;

      const alert = await createAlertIfNotDuplicate({
        organizationId,
        category: 'BUILDING_WATER_IMBALANCE',
        buildingId: building._id,
        detectedValue: mainTotal,
        expectedValue: subTotal,
        unit: 'm³',
        severity,
        explanation: `${building.name} main meter recorded ${mainTotal.toFixed(2)} m³ while sub-meters totaled ${subTotal.toFixed(2)} m³ (${imbalancePct.toFixed(1)}% unaccounted over ${days} days). This statistical imbalance requires riser/shaft inspection.`,
        recommendedAction: 'Audit unmetered taps, inspect main riser pipelines, and verify sub-meter calibration.',
      });
      if (alert) generatedAlerts.push(alert);
    }
  }

  return { generatedAlerts, buildingImbalances };
};

// Register hook into readingService
registerReadingAnomalyHook(evaluateReadingAnomalies);
