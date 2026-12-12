import crypto from 'crypto';
import mongoose from 'mongoose';
import { NOTIFICATION_TYPES, READING_SOURCES, ROLES } from '../config/constants.js';
import { Building } from '../models/Building.js';
import { MeterReading } from '../models/MeterReading.js';
import { ShortageIncident } from '../models/ShortageIncident.js';
import { WaterTank } from '../models/WaterTank.js';
import { recordAudit } from '../services/auditService.js';
import { notifyOrganizationRoles } from '../services/notificationService.js';
import { getPrimaryConsumptionMeterIds } from '../services/readingService.js';
import { ApiError } from '../utils/ApiError.js';
import { sendSuccess } from '../utils/ApiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { isValidObjectId } from '../utils/pagination.js';

const genCode = () => `SHRT-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;

export const computeShortageForecast = async (organizationId) => {
  const orgObjectId = new mongoose.Types.ObjectId(organizationId);
  const [tanks, primaryMeterIds] = await Promise.all([
    WaterTank.find({ organizationId, status: 'ACTIVE' }),
    getPrimaryConsumptionMeterIds(organizationId),
  ]);

  const totalCapacityLitres = tanks.reduce((s, t) => s + t.capacityLitres, 0);
  const totalAvailableLitres = tanks.reduce((s, t) => s + t.currentQuantityLitres, 0);
  const lowTanks = tanks.filter((t) => t.currentQuantityLitres <= t.minThresholdLitres);

  // Recent 14-day consumption average from actual/recorded non-simulated leaf readings
  const fourteenDaysAgo = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000);
  const dailyAgg = await MeterReading.aggregate([
    {
      $match: {
        organizationId: orgObjectId,
        meterId: { $in: primaryMeterIds },
        source: { $ne: READING_SOURCES.SIMULATED },
        recordedAt: { $gte: fourteenDaysAgo },
        consumptionM3: { $gt: 0 },
      },
    },
    {
      $group: {
        _id: { $dateToString: { format: '%Y-%m-%d', date: '$recordedAt' } },
        dailyM3: { $sum: '$consumptionM3' },
      },
    },
  ]);

  let avgDailyLitres = null;
  let estimatedDaysRemaining = null;
  let forecastNote = 'Unavailable — insufficient historical consumption data (need at least 2 days of readings).';

  if (dailyAgg.length >= 2) {
    const totalM3 = dailyAgg.reduce((s, d) => s + d.dailyM3, 0);
    avgDailyLitres = Number(((totalM3 / dailyAgg.length) * 1000).toFixed(2));
    if (avgDailyLitres > 0) {
      estimatedDaysRemaining = Number((totalAvailableLitres / avgDailyLitres).toFixed(1));
      forecastNote = `Based on ${dailyAgg.length} active consumption days over the last 14 days.`;
    } else {
      forecastNote = 'Unavailable — average daily consumption is zero.';
    }
  }

  return {
    totalCapacityLitres,
    totalAvailableLitres,
    utilizationPercent:
      totalCapacityLitres > 0
        ? Number(((totalAvailableLitres / totalCapacityLitres) * 100).toFixed(2))
        : 0,
    lowTanksCount: lowTanks.length,
    lowTanks,
    avgDailyLitres,
    estimatedDaysRemaining,
    forecastNote,
  };
};

export const getShortageOverview = asyncHandler(async (req, res) => {
  const [forecast, incidents] = await Promise.all([
    computeShortageForecast(req.orgId),
    ShortageIncident.find({ organizationId: req.orgId })
      .populate('affectedBuildingIds', 'name code')
      .populate('createdBy', 'name role')
      .sort({ startedAt: -1 })
      .limit(50),
  ]);

  return sendSuccess(res, {
    message: 'Shortage overview retrieved',
    data: { forecast, incidents },
  });
});

export const createShortageIncident = asyncHandler(async (req, res) => {
  const { title, announcement, severity, affectedBuildingIds, notifyResidents } = req.body;
  if (Array.isArray(affectedBuildingIds) && affectedBuildingIds.length > 0) {
    for (const id of affectedBuildingIds) {
      if (!isValidObjectId(String(id))) throw new ApiError(400, 'Invalid buildingId in affectedBuildingIds');
    }
    const foundCount = await Building.countDocuments({
      _id: { $in: affectedBuildingIds },
      organizationId: req.orgId,
    });
    if (foundCount !== affectedBuildingIds.length) {
      throw new ApiError(404, 'One or more affected buildings do not belong to your organization');
    }
  }
  const forecast = await computeShortageForecast(req.orgId);

  const incident = await ShortageIncident.create({
    organizationId: req.orgId,
    incidentCode: genCode(),
    title,
    announcement,
    severity,
    affectedBuildingIds: affectedBuildingIds || [],
    estimatedDaysRemaining: forecast.estimatedDaysRemaining,
    availableLitresAtTime: forecast.totalAvailableLitres,
    status: 'ACTIVE',
    createdBy: req.user._id,
  });

  if (notifyResidents) {
    await notifyOrganizationRoles({
      organizationId: req.orgId,
      roles: [ROLES.RESIDENT, ROLES.WATER_MANAGER, ROLES.ORG_ADMIN],
      type: NOTIFICATION_TYPES.WATER_SHORTAGE,
      title: `Water Shortage Notice: ${title}`,
      message: announcement,
      entityType: 'ShortageIncident',
      entityId: incident._id,
      severity: severity === 'CRITICAL' ? 'CRITICAL' : 'WARNING',
    });
  }

  await recordAudit({
    req,
    organizationId: req.orgId,
    action: 'SHORTAGE_INCIDENT_CREATE',
    entityType: 'ShortageIncident',
    entityId: incident._id,
    summary: `Published shortage incident "${title}" (${severity})`,
  });

  const populated = await ShortageIncident.findById(incident._id).populate(
    'affectedBuildingIds',
    'name code'
  );

  return sendSuccess(res, {
    statusCode: 201,
    message: 'Shortage announcement created',
    data: populated,
  });
});

export const resolveShortageIncident = asyncHandler(async (req, res) => {
  const incident = await ShortageIncident.findOne({ _id: req.params.id, organizationId: req.orgId });
  if (!incident) throw new ApiError(404, 'Shortage incident not found');

  incident.status = req.body.status || 'RESOLVED';
  incident.resolutionNotes = req.body.resolutionNotes || '';
  if (incident.status === 'RESOLVED') {
    incident.resolvedAt = new Date();
  }
  await incident.save();

  await recordAudit({
    req,
    organizationId: req.orgId,
    action: 'SHORTAGE_INCIDENT_UPDATE',
    entityType: 'ShortageIncident',
    entityId: incident._id,
    summary: `Updated shortage incident ${incident.incidentCode} to ${incident.status}`,
  });

  return sendSuccess(res, {
    message: 'Shortage incident updated',
    data: incident,
  });
});
