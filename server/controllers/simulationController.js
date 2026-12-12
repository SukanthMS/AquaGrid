import { MeterReading } from '../models/MeterReading.js';
import { Organization } from '../models/Organization.js';
import { TankReading } from '../models/TankReading.js';
import { recordAudit } from '../services/auditService.js';
import {
  clearSimulatedRecords,
  executeSimulationTick,
  syncSimulationTimer,
} from '../services/simulationService.js';
import { ApiError } from '../utils/ApiError.js';
import { sendSuccess } from '../utils/ApiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const getSimulationStatus = asyncHandler(async (req, res) => {
  const org = await Organization.findById(req.orgId).select('settings.simulation name');
  if (!org) throw new ApiError(404, 'Organization not found');

  const [simMeterCount, simTankCount] = await Promise.all([
    MeterReading.countDocuments({ organizationId: req.orgId, source: 'SIMULATED' }),
    TankReading.countDocuments({ organizationId: req.orgId, source: 'SIMULATED' }),
  ]);

  return sendSuccess(res, {
    message: 'Simulation status retrieved',
    data: {
      config: org.settings?.simulation || {
        enabled: false,
        paused: false,
        intervalSeconds: 30,
        abnormalScenarioProbability: 0.15,
      },
      counts: {
        simulatedMeterReadings: simMeterCount,
        simulatedTankReadings: simTankCount,
      },
    },
  });
});

export const updateSimulationConfig = asyncHandler(async (req, res) => {
  const org = await Organization.findById(req.orgId);
  if (!org) throw new ApiError(404, 'Organization not found');

  const { enabled, paused, intervalSeconds, abnormalScenarioProbability } = req.body;
  const sim = org.settings.simulation;

  if (typeof enabled === 'boolean') sim.enabled = enabled;
  if (typeof paused === 'boolean') sim.paused = paused;
  if (intervalSeconds !== undefined) {
    sim.intervalSeconds = Math.min(3600, Math.max(5, Number(intervalSeconds)));
  }
  if (abnormalScenarioProbability !== undefined) {
    sim.abnormalScenarioProbability = Math.min(1, Math.max(0, Number(abnormalScenarioProbability)));
  }

  await org.save();
  await syncSimulationTimer(req.orgId);

  await recordAudit({
    req,
    organizationId: req.orgId,
    action: 'SIMULATION_CONFIG_UPDATE',
    entityType: 'Organization',
    entityId: org._id,
    summary: `Simulation config: enabled=${sim.enabled}, paused=${sim.paused}, interval=${sim.intervalSeconds}s`,
  });

  return sendSuccess(res, {
    message: 'Simulation settings updated',
    data: org.settings.simulation,
  });
});

export const triggerSimulationTick = asyncHandler(async (req, res) => {
  const org = await Organization.findById(req.orgId).select('settings.simulation');
  if (!org?.settings?.simulation?.enabled) {
    throw new ApiError(400, 'Simulation must be enabled by an administrator before running');
  }

  const result = await executeSimulationTick(req.orgId, {
    forceSingleTick: true,
    forceAbnormal: Boolean(req.body?.forceAbnormal),
  });

  await recordAudit({
    req,
    organizationId: req.orgId,
    action: 'SIMULATION_TICK_MANUAL',
    entityType: 'Organization',
    entityId: req.orgId,
    summary: `Triggered simulation cycle (${result?.meterReadingsCreated || 0} meter, ${result?.tankReadingsCreated || 0} tank readings)`,
  });

  return sendSuccess(res, {
    message: 'Simulation cycle executed',
    data: result,
  });
});

export const deleteSimulationData = asyncHandler(async (req, res) => {
  const result = await clearSimulatedRecords(req.orgId);

  await recordAudit({
    req,
    organizationId: req.orgId,
    action: 'SIMULATION_RECORDS_CLEARED',
    entityType: 'MeterReading',
    summary: `Cleared simulated records (${result.deletedMeterReadings} meter, ${result.deletedTankReadings} tank)`,
  });

  return sendSuccess(res, {
    message: 'Simulated records cleared without affecting manual/CSV readings',
    data: result,
  });
});
