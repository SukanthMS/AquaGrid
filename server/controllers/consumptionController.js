import mongoose from 'mongoose';
import { ROLES } from '../config/constants.js';
import { Household } from '../models/Household.js';
import { MeterReading } from '../models/MeterReading.js';
import { WaterMeter } from '../models/WaterMeter.js';
import { getPrimaryConsumptionMeterIds } from '../services/readingService.js';
import { ApiError } from '../utils/ApiError.js';
import { sendSuccess } from '../utils/ApiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { ensureString, isValidObjectId } from '../utils/pagination.js';

export const getConsumptionAnalytics = asyncHandler(async (req, res) => {
  const orgObjectId = new mongoose.Types.ObjectId(req.orgId);
  const match = { organizationId: orgObjectId };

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

    match.$or = [
      { householdId: { $in: hIds } },
      ...(mIds.length ? [{ meterId: { $in: mIds }, householdId: { $in: [...hIds, null] } }] : []),
    ];
  } else {
    const buildingId = ensureString(req.query.buildingId);
    const householdId = ensureString(req.query.householdId);
    const meterId = ensureString(req.query.meterId);

    if (buildingId) {
      if (!isValidObjectId(buildingId)) throw new ApiError(400, 'Invalid buildingId');
      match.buildingId = new mongoose.Types.ObjectId(buildingId);
    }
    if (householdId) {
      if (!isValidObjectId(householdId)) throw new ApiError(400, 'Invalid householdId');
      match.householdId = new mongoose.Types.ObjectId(householdId);
    }
    if (meterId) {
      if (!isValidObjectId(meterId)) throw new ApiError(400, 'Invalid meterId');
      match.meterId = new mongoose.Types.ObjectId(meterId);
    } else if (!householdId) {
      const primaryIds = await getPrimaryConsumptionMeterIds(req.orgId);
      match.meterId = { $in: primaryIds };
    }
  }

  const source = ensureString(req.query.source);
  if (source) match.source = source;

  const startDate = ensureString(req.query.startDate);
  const endDate = ensureString(req.query.endDate);
  if (startDate || endDate) {
    match.recordedAt = {};
    if (startDate) {
      const d = new Date(startDate);
      if (Number.isNaN(d.getTime())) throw new ApiError(400, 'Invalid startDate');
      match.recordedAt.$gte = d;
    }
    if (endDate) {
      const d = new Date(endDate);
      if (Number.isNaN(d.getTime())) throw new ApiError(400, 'Invalid endDate');
      match.recordedAt.$lte = d;
    }
  }

  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const startOfWeek = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
  const startOfPrevMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const endOfPrevMonth = new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59, 999);
  const startOfYear = new Date(now.getFullYear(), 0, 1);

  const [
    dailySeries,
    monthlySeries,
    buildingComparison,
    householdDistribution,
    periodTotals,
  ] = await Promise.all([
    MeterReading.aggregate([
      { $match: match },
      {
        $group: {
          _id: { $dateToString: { format: '%Y-%m-%d', date: '$recordedAt' } },
          consumptionM3: { $sum: '$consumptionM3' },
          readingsCount: { $sum: 1 },
        },
      },
      { $sort: { _id: 1 } },
      { $limit: 90 },
    ]),
    MeterReading.aggregate([
      { $match: match },
      {
        $group: {
          _id: { $dateToString: { format: '%Y-%m', date: '$recordedAt' } },
          consumptionM3: { $sum: '$consumptionM3' },
        },
      },
      { $sort: { _id: 1 } },
      { $limit: 12 },
    ]),
    req.user.role === ROLES.RESIDENT
      ? Promise.resolve([])
      : MeterReading.aggregate([
          { $match: { ...match, buildingId: { $ne: null } } },
          {
            $group: {
              _id: '$buildingId',
              consumptionM3: { $sum: '$consumptionM3' },
            },
          },
          {
            $lookup: {
              from: 'buildings',
              localField: '_id',
              foreignField: '_id',
              as: 'building',
            },
          },
          { $unwind: '$building' },
          {
            $project: {
              name: '$building.name',
              code: '$building.code',
              consumptionM3: { $round: ['$consumptionM3', 2] },
            },
          },
          { $sort: { consumptionM3: -1 } },
        ]),
    req.user.role === ROLES.RESIDENT
      ? Promise.resolve([])
      : MeterReading.aggregate([
          { $match: { ...match, householdId: { $ne: null } } },
          {
            $group: {
              _id: '$householdId',
              consumptionM3: { $sum: '$consumptionM3' },
            },
          },
          {
            $lookup: {
              from: 'households',
              localField: '_id',
              foreignField: '_id',
              as: 'household',
            },
          },
          { $unwind: '$household' },
          {
            $project: {
              householdNumber: '$household.householdNumber',
              consumptionM3: { $round: ['$consumptionM3', 2] },
            },
          },
          { $sort: { consumptionM3: -1 } },
          { $limit: 15 },
        ]),
    MeterReading.aggregate([
      { $match: match },
      {
        $facet: {
          today: [
            { $match: { recordedAt: { $gte: startOfToday } } },
            { $group: { _id: null, total: { $sum: '$consumptionM3' } } },
          ],
          weekly: [
            { $match: { recordedAt: { $gte: startOfWeek } } },
            { $group: { _id: null, total: { $sum: '$consumptionM3' } } },
          ],
          monthly: [
            { $match: { recordedAt: { $gte: startOfMonth } } },
            { $group: { _id: null, total: { $sum: '$consumptionM3' } } },
          ],
          prevMonth: [
            { $match: { recordedAt: { $gte: startOfPrevMonth, $lte: endOfPrevMonth } } },
            { $group: { _id: null, total: { $sum: '$consumptionM3' } } },
          ],
          yearly: [
            { $match: { recordedAt: { $gte: startOfYear } } },
            { $group: { _id: null, total: { $sum: '$consumptionM3' } } },
          ],
          overall: [
            { $group: { _id: null, total: { $sum: '$consumptionM3' } } },
          ],
        },
      },
    ]),
  ]);

  const facet = periodTotals[0] || {};
  const dailyValues = dailySeries.map((d) => Number(d.consumptionM3.toFixed(2)));
  const avgDailyM3 =
    dailyValues.length > 0
      ? Number((dailyValues.reduce((s, v) => s + v, 0) / dailyValues.length).toFixed(2))
      : 0;
  const highestDailyM3 = dailyValues.length > 0 ? Math.max(...dailyValues) : 0;
  const lowestDailyM3 = dailyValues.length > 0 ? Math.min(...dailyValues) : 0;

  return sendSuccess(res, {
    message: 'Consumption analytics retrieved',
    data: {
      summary: {
        todayM3: Number((facet.today?.[0]?.total || 0).toFixed(2)),
        weeklyM3: Number((facet.weekly?.[0]?.total || 0).toFixed(2)),
        monthlyM3: Number((facet.monthly?.[0]?.total || 0).toFixed(2)),
        previousMonthM3: Number((facet.prevMonth?.[0]?.total || 0).toFixed(2)),
        yearlyM3: Number((facet.yearly?.[0]?.total || 0).toFixed(2)),
        overallM3: Number((facet.overall?.[0]?.total || 0).toFixed(2)),
        avgDailyM3,
        highestDailyM3,
        lowestDailyM3,
      },
      dailySeries: dailySeries.map((d) => ({
        date: d._id,
        consumptionM3: Number(d.consumptionM3.toFixed(2)),
        readingsCount: d.readingsCount,
      })),
      monthlySeries: monthlySeries.map((m) => ({
        month: m._id,
        consumptionM3: Number(m.consumptionM3.toFixed(2)),
      })),
      buildingComparison,
      householdDistribution,
    },
  });
});
