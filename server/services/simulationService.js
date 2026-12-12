import mongoose from 'mongoose';
import { READING_SOURCES } from '../config/constants.js';
import { runInTransaction } from '../config/db.js';
import { LeakageAlert } from '../models/LeakageAlert.js';
import { MeterReading } from '../models/MeterReading.js';
import { Organization } from '../models/Organization.js';
import { TankReading } from '../models/TankReading.js';
import { WaterMeter } from '../models/WaterMeter.js';
import { WaterTank } from '../models/WaterTank.js';
import { emitOrgEvent } from './notificationService.js';
import { recordMeterReading } from './readingService.js';
import { adjustTankLevel } from './tankService.js';

// Active intervals keyed by organizationId string
const activeTimers = new Map();
const inFlightTicks = new Set();

export const executeSimulationTick = async (organizationId, options = {}) => {
  const key = organizationId.toString();
  if (inFlightTicks.has(key) && !options.forceSingleTick) {
    return null;
  }
  inFlightTicks.add(key);

  try {
    const org = await Organization.findById(organizationId);
    if (!org || org.status !== 'ACTIVE') return null;

    const simConfig = org.settings?.simulation || {};
    if (!options.forceSingleTick && (!simConfig.enabled || simConfig.paused)) {
      return null;
    }

    const abnormalProb =
      options.forceAbnormal
        ? 1.0
        : typeof simConfig.abnormalScenarioProbability === 'number' &&
          Number.isFinite(simConfig.abnormalScenarioProbability)
        ? Math.max(0, Math.min(1, simConfig.abnormalScenarioProbability))
        : 0.15;

    const meters = await WaterMeter.find({ organizationId, status: 'ACTIVE' }).limit(30);
    const tanks = await WaterTank.find({ organizationId, status: 'ACTIVE' }).limit(10);

    const generatedMeterReadings = [];
    const generatedTankReadings = [];
    const now = new Date();

    for (const meter of meters) {
      const baseDelta =
        meter.meterType === 'MAIN_BUILDING'
          ? 4.0 + Math.random() * 3.0
          : meter.meterType === 'INDUSTRIAL'
          ? 8.0 + Math.random() * 5.0
          : 0.25 + Math.random() * 0.45;

      const isAbnormal = Math.random() < abnormalProb;
      let delta;
      if (isAbnormal) {
        const recent = await MeterReading.find({
          organizationId,
          meterId: meter._id,
          consumptionM3: { $gt: 0 },
        })
          .sort({ recordedAt: -1 })
          .limit(6)
          .select('consumptionM3');
        const avgRecent =
          recent.length > 0
            ? recent.reduce((s, r) => s + r.consumptionM3, 0) / recent.length
            : baseDelta;
        const spikeFloor = (org.settings?.anomalyThresholds?.suddenSpikeMultiplier || 2.0) + 0.8;
        const multiplier = spikeFloor + Math.random() * 1.5;
        delta = Number((Math.max(baseDelta, avgRecent) * multiplier).toFixed(3));
      } else {
        delta = Number(baseDelta.toFixed(3));
      }
      const nextValue = Number((meter.currentReadingM3 + delta).toFixed(3));

      try {
        const reading = await recordMeterReading({
          organizationId,
          meterId: meter._id,
          readingValue: nextValue,
          unit: 'M3',
          recordedAt: new Date(now.getTime() + generatedMeterReadings.length * 10),
          source: READING_SOURCES.SIMULATED,
          notes: isAbnormal
            ? 'Simulated abnormal consumption scenario'
            : 'Simulated routine consumption cycle',
        });
        generatedMeterReadings.push(reading);
      } catch {
        // Skip if timestamp collision
      }
    }

    for (const tank of tanks) {
      const pctShift = (Math.random() * 0.07 - 0.03) * tank.capacityLitres;
      const delta = Math.round(pctShift);
      if (delta === 0) continue;

      try {
        const result = await runInTransaction(async (session) =>
          adjustTankLevel({
            organizationId,
            tankId: tank._id,
            changeType: 'SIMULATED_UPDATE',
            quantityLitres: 0,
            deltaLitresOverride: delta,
            source: 'SIMULATED',
            notes: `Simulated ${delta >= 0 ? 'inflow' : 'outflow'} cycle`,
            session,
          })
        );
        generatedTankReadings.push(result.reading);
      } catch {
        // Skip concurrent conflict
      }
    }

    emitOrgEvent(organizationId, 'simulation:tick', {
      meterReadingsCount: generatedMeterReadings.length,
      tankReadingsCount: generatedTankReadings.length,
      timestamp: now.toISOString(),
    });

    return {
      meterReadingsCreated: generatedMeterReadings.length,
      tankReadingsCreated: generatedTankReadings.length,
    };
  } finally {
    inFlightTicks.delete(key);
  }
};

export const syncSimulationTimer = async (organizationId) => {
  const key = organizationId.toString();
  if (activeTimers.has(key)) {
    clearInterval(activeTimers.get(key));
    activeTimers.delete(key);
  }

  const org = await Organization.findById(organizationId).select('settings status');
  const sim = org?.settings?.simulation;
  if (!org || org.status !== 'ACTIVE' || !sim?.enabled || sim?.paused) {
    return;
  }

  const parsedSeconds = Number(sim.intervalSeconds);
  const safeSeconds = Number.isFinite(parsedSeconds)
    ? Math.max(5, Math.min(3600, parsedSeconds))
    : 30;
  const intervalMs = safeSeconds * 1000;

  const timer = setInterval(() => {
    executeSimulationTick(key).catch((err) =>
      console.error(`[Simulation Tick Error org=${key}]`, err.message)
    );
  }, intervalMs);

  activeTimers.set(key, timer);
};

export const stopAllSimulationTimers = () => {
  for (const timer of activeTimers.values()) {
    clearInterval(timer);
  }
  activeTimers.clear();
};

export const clearSimulatedRecords = async (organizationId) => {
  const orgObjectId = new mongoose.Types.ObjectId(organizationId);

  // Sum simulated tank deltas BEFORE deleting TankReading so tanks revert accurately
  const simTankDeltas = await TankReading.aggregate([
    { $match: { organizationId: orgObjectId, source: 'SIMULATED' } },
    { $group: { _id: '$tankId', netDelta: { $sum: '$deltaLitres' } } },
  ]);

  const [meterDel, tankDel, alertDel] = await Promise.all([
    MeterReading.deleteMany({ organizationId, source: READING_SOURCES.SIMULATED }),
    TankReading.deleteMany({ organizationId, source: 'SIMULATED' }),
    LeakageAlert.deleteMany({ organizationId, source: 'SIMULATED' }),
  ]);

  // Revert net simulated quantity changes on affected tanks without touching real readings
  for (const entry of simTankDeltas) {
    const tank = await WaterTank.findOne({ _id: entry._id, organizationId });
    if (!tank) continue;
    const latestActual = await TankReading.findOne({
      organizationId,
      tankId: tank._id,
      source: { $ne: 'SIMULATED' },
    }).sort({ recordedAt: -1 });
    const reverted = Math.max(
      0,
      Math.min(tank.capacityLitres, Number((tank.currentQuantityLitres - entry.netDelta).toFixed(2)))
    );
    tank.currentQuantityLitres = reverted;
    tank.lastUpdatedAt = latestActual ? latestActual.recordedAt : tank.createdAt;
    await tank.save();
  }

  // Recalculate currentReadingM3 for meters from their latest remaining non-simulated reading in current epoch
  const meters = await WaterMeter.find({ organizationId });
  for (const meter of meters) {
    const epoch = meter.replacementEpoch || 0;
    const epochFilter =
      epoch === 0
        ? { $or: [{ replacementEpoch: 0 }, { replacementEpoch: { $exists: false } }] }
        : { replacementEpoch: epoch };
    const latest = await MeterReading.findOne({
      organizationId,
      meterId: meter._id,
      ...epochFilter,
    }).sort({ recordedAt: -1 });
    meter.currentReadingM3 = latest ? latest.readingValueM3 : meter.initialReadingM3;
    meter.lastReadingAt = latest ? latest.recordedAt : null;
    await meter.save();
  }

  return {
    deletedMeterReadings: meterDel.deletedCount,
    deletedTankReadings: tankDel.deletedCount,
    deletedSimulatedAlerts: alertDel.deletedCount,
  };
};
