import crypto from 'crypto';
import { ALERT_SEVERITIES, NOTIFICATION_TYPES, ROLES } from '../config/constants.js';
import { LeakageAlert } from '../models/LeakageAlert.js';
import { Organization } from '../models/Organization.js';
import { TankReading } from '../models/TankReading.js';
import { WaterTank } from '../models/WaterTank.js';
import { ApiError } from '../utils/ApiError.js';
import { notifyOrganizationRoles } from './notificationService.js';

const genAlertCode = () => `ALT-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

export const adjustTankLevel = async ({
  organizationId,
  tankId,
  changeType, // 'INFLOW' | 'OUTFLOW' | 'MANUAL_SET' | 'SIMULATED_UPDATE'
  quantityLitres,
  deltaLitresOverride = null,
  source = 'MANUAL',
  userId = null,
  notes = '',
  session = null,
  isDemoData = false,
}) => {
  const tank = await WaterTank.findOne({ _id: tankId, organizationId }).session(session);
  if (!tank) {
    throw new ApiError(404, 'Water tank not found in your organization');
  }
  if (tank.status === 'INACTIVE' && changeType !== 'MANUAL_SET') {
    throw new ApiError(400, `Cannot record ${changeType.toLowerCase()} on inactive tank ${tank.name}`);
  }

  const prevQty = tank.currentQuantityLitres;
  let newQty = prevQty;
  let delta = 0;

  if (changeType === 'INFLOW') {
    if (!Number.isFinite(quantityLitres) || quantityLitres <= 0) {
      throw new ApiError(400, 'Inflow quantity must be positive');
    }
    if (prevQty + quantityLitres > tank.capacityLitres) {
      throw new ApiError(
        400,
        `Inflow (${quantityLitres} L) would exceed tank capacity (${tank.capacityLitres} L). Available headroom: ${tank.capacityLitres - prevQty} L.`
      );
    }
    delta = quantityLitres;
    const updated = await WaterTank.findOneAndUpdate(
      {
        _id: tank._id,
        organizationId,
        $expr: { $lte: [{ $add: ['$currentQuantityLitres', delta] }, '$capacityLitres'] },
      },
      { $inc: { currentQuantityLitres: delta }, $set: { lastUpdatedAt: new Date() } },
      { new: true, session }
    );
    if (!updated) throw new ApiError(409, 'Concurrent tank update exceeded capacity');
    newQty = updated.currentQuantityLitres;
  } else if (changeType === 'OUTFLOW') {
    if (!Number.isFinite(quantityLitres) || quantityLitres <= 0) {
      throw new ApiError(400, 'Outflow quantity must be positive');
    }
    if (prevQty < quantityLitres) {
      throw new ApiError(
        400,
        `Insufficient water in ${tank.name}. Available: ${prevQty} L, requested outflow: ${quantityLitres} L.`
      );
    }
    delta = -quantityLitres;
    const updated = await WaterTank.findOneAndUpdate(
      {
        _id: tank._id,
        organizationId,
        currentQuantityLitres: { $gte: quantityLitres },
      },
      { $inc: { currentQuantityLitres: delta }, $set: { lastUpdatedAt: new Date() } },
      { new: true, session }
    );
    if (!updated) throw new ApiError(409, 'Insufficient water due to concurrent operation');
    newQty = updated.currentQuantityLitres;
  } else {
    // MANUAL_SET or SIMULATED_UPDATE with optimistic concurrency guard
    if (deltaLitresOverride !== null) {
      newQty = Math.max(0, Math.min(tank.capacityLitres, prevQty + deltaLitresOverride));
    } else {
      if (!Number.isFinite(quantityLitres) || quantityLitres < 0 || quantityLitres > tank.capacityLitres) {
        throw new ApiError(400, `Quantity must be between 0 and ${tank.capacityLitres} L`);
      }
      newQty = quantityLitres;
    }
    delta = Number((newQty - prevQty).toFixed(2));
    const updated = await WaterTank.findOneAndUpdate(
      { _id: tank._id, organizationId, currentQuantityLitres: prevQty },
      { $set: { currentQuantityLitres: newQty, lastUpdatedAt: new Date() } },
      { new: true, session }
    );
    if (!updated) {
      throw new ApiError(409, 'Tank level changed concurrently; please retry your update');
    }
  }

  const [reading] = await TankReading.create(
    [
      {
        organizationId,
        tankId: tank._id,
        changeType,
        previousQuantityLitres: prevQty,
        deltaLitres: delta,
        newQuantityLitres: newQty,
        source,
        recordedAt: new Date(),
        recordedBy: userId,
        notes,
        isDemoData,
      },
    ],
    session ? { session } : {}
  );

  await evaluateTankAlerts({
    organizationId,
    tank,
    prevQty,
    newQty,
    changeType,
    alertSource: source === 'SIMULATED' ? 'SIMULATED' : 'ACTUAL',
    isDemoData,
    session,
  });

  const refreshedTank = await WaterTank.findById(tank._id)
    .session(session)
    .populate('buildingId', 'name code');
  return { tank: refreshedTank, reading };
};

export const evaluateTankAlerts = async ({
  organizationId,
  tank,
  prevQty,
  newQty,
  changeType,
  alertSource = 'ACTUAL',
  isDemoData = false,
  session = null,
}) => {
  try {
    const opts = session ? { session } : {};
    const twelveHoursAgo = new Date(Date.now() - 12 * 60 * 60 * 1000);

    if (newQty <= tank.minThresholdLitres) {
      const existing = await LeakageAlert.findOne({
        organizationId,
        tankId: tank._id,
        category: 'LOW_TANK_LEVEL',
        $or: [
          { status: { $in: ['NEW', 'ACKNOWLEDGED', 'INVESTIGATING'] } },
          { status: 'DISMISSED', detectedAt: { $gte: twelveHoursAgo } },
        ],
      }).session(session);

      if (!existing) {
        const [alert] = await LeakageAlert.create(
          [
            {
              organizationId,
              alertCode: genAlertCode(),
              category: 'LOW_TANK_LEVEL',
              buildingId: tank.buildingId,
              tankId: tank._id,
              detectedValue: newQty,
              expectedValue: tank.minThresholdLitres,
              unit: 'L',
              severity:
                newQty <= tank.minThresholdLitres * 0.5
                  ? ALERT_SEVERITIES.CRITICAL
                  : ALERT_SEVERITIES.HIGH,
              explanation: `${tank.name} dropped to ${newQty} L (minimum threshold: ${tank.minThresholdLitres} L).`,
              recommendedAction: 'Schedule reservoir refill or inspect distribution outflows.',
              source: alertSource,
              isDemoData,
            },
          ],
          opts
        );
        await notifyOrganizationRoles({
          organizationId,
          roles: [ROLES.ORG_ADMIN, ROLES.WATER_MANAGER],
          type: NOTIFICATION_TYPES.LOW_TANK_LEVEL,
          title: `Low Tank Alert: ${tank.name}`,
          message: alert.explanation,
          entityType: 'WaterTank',
          entityId: tank._id,
          severity: 'CRITICAL',
        });
      }
    } else if (newQty >= tank.maxThresholdLitres) {
      const existing = await LeakageAlert.findOne({
        organizationId,
        tankId: tank._id,
        category: 'OVERFLOW_RISK',
        $or: [
          { status: { $in: ['NEW', 'ACKNOWLEDGED', 'INVESTIGATING'] } },
          { status: 'DISMISSED', detectedAt: { $gte: twelveHoursAgo } },
        ],
      }).session(session);

      if (!existing) {
        const [alert] = await LeakageAlert.create(
          [
            {
              organizationId,
              alertCode: genAlertCode(),
              category: 'OVERFLOW_RISK',
              buildingId: tank.buildingId,
              tankId: tank._id,
              detectedValue: newQty,
              expectedValue: tank.maxThresholdLitres,
              unit: 'L',
              severity: ALERT_SEVERITIES.MEDIUM,
              explanation: `${tank.name} reached ${newQty} L (max threshold: ${tank.maxThresholdLitres} L).`,
              recommendedAction: 'Reduce inflow valve rate to prevent tank overflow.',
              source: alertSource,
              isDemoData,
            },
          ],
          opts
        );
        await notifyOrganizationRoles({
          organizationId,
          roles: [ROLES.ORG_ADMIN, ROLES.WATER_MANAGER],
          type: NOTIFICATION_TYPES.LOW_TANK_LEVEL,
          title: `Tank Overflow Risk: ${tank.name}`,
          message: alert.explanation,
          entityType: 'WaterTank',
          entityId: tank._id,
          severity: 'WARNING',
        });
      }
    }

    // Unexpected tank reduction check (exclude deliberate OUTFLOW & MANUAL_SET adjustments)
    if (prevQty > 0 && newQty < prevQty && changeType !== 'OUTFLOW' && changeType !== 'MANUAL_SET') {
      const org = await Organization.findById(organizationId).select('settings').session(session);
      const dropThresholdPct = org?.settings?.anomalyThresholds?.unexpectedTankDropPercent || 12;
      const dropPct = ((prevQty - newQty) / tank.capacityLitres) * 100;
      if (dropPct >= dropThresholdPct) {
        const existingDrop = await LeakageAlert.findOne({
          organizationId,
          tankId: tank._id,
          category: 'UNEXPECTED_TANK_REDUCTION',
          $or: [
            { status: { $in: ['NEW', 'ACKNOWLEDGED', 'INVESTIGATING'] } },
            { status: 'DISMISSED', detectedAt: { $gte: twelveHoursAgo } },
          ],
          detectedAt: { $gte: twelveHoursAgo },
        }).session(session);

        if (!existingDrop) {
          const [alert] = await LeakageAlert.create(
            [
              {
                organizationId,
                alertCode: genAlertCode(),
                category: 'UNEXPECTED_TANK_REDUCTION',
                buildingId: tank.buildingId,
                tankId: tank._id,
                detectedValue: Number(dropPct.toFixed(2)),
                expectedValue: dropThresholdPct,
                unit: '%',
                severity:
                  dropPct >= dropThresholdPct * 2
                    ? ALERT_SEVERITIES.CRITICAL
                    : ALERT_SEVERITIES.HIGH,
                explanation: `Unscheduled drop of ${(prevQty - newQty).toFixed(0)} L (${dropPct.toFixed(1)}% capacity) recorded in ${tank.name}.`,
                recommendedAction:
                  'Inspect tank outlet valves, float switches, and main riser pipes.',
                source: alertSource,
                isDemoData,
              },
            ],
            opts
          );
          await notifyOrganizationRoles({
            organizationId,
            roles: [ROLES.ORG_ADMIN, ROLES.WATER_MANAGER],
            type: NOTIFICATION_TYPES.UNUSUAL_CONSUMPTION,
            title: `Unexpected Tank Drop: ${tank.name}`,
            message: alert.explanation,
            entityType: 'WaterTank',
            entityId: tank._id,
            severity: 'CRITICAL',
          });
        }
      }
    }
  } catch (err) {
    console.error('[Tank Alert Evaluation Error]', err.message);
  }
};
