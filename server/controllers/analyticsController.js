import mongoose from 'mongoose';
import {
  ALERT_STATUSES,
  COMPLAINT_STATUSES,
  PAYMENT_STATUSES,
  TANKER_STATUSES,
} from '../config/constants.js';
import { Building } from '../models/Building.js';
import { Household } from '../models/Household.js';
import { LeakageAlert } from '../models/LeakageAlert.js';
import { MaintenanceComplaint } from '../models/MaintenanceComplaint.js';
import { MeterReading } from '../models/MeterReading.js';
import { TankerRequest } from '../models/TankerRequest.js';
import { WaterBill } from '../models/WaterBill.js';
import { WaterMeter } from '../models/WaterMeter.js';
import { WaterTank } from '../models/WaterTank.js';
import { scanBuildingWaterImbalance } from '../services/anomalyService.js';
import { getPrimaryConsumptionMeterIds } from '../services/readingService.js';
import { sendSuccess } from '../utils/ApiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const getOrganizationAnalytics = asyncHandler(async (req, res) => {
  const orgObjectId = new mongoose.Types.ObjectId(req.orgId);
  const now = new Date();
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
  const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
  const primaryMeterIds = await getPrimaryConsumptionMeterIds(req.orgId);
  const readingScope = { organizationId: orgObjectId, meterId: { $in: primaryMeterIds } };

  const [
    consumptionTotalAgg,
    monthlyConsumptionAgg,
    tanks,
    activeMeters,
    registeredHouseholds,
    activeBuildings,
    activeLeakageAlerts,
    openComplaints,
    pendingTankerRequests,
    billingAgg,
    dailyTrend,
    buildingUsage,
    imbalanceData,
  ] = await Promise.all([
    MeterReading.aggregate([
      { $match: readingScope },
      { $group: { _id: null, totalM3: { $sum: '$consumptionM3' } } },
    ]),
    MeterReading.aggregate([
      { $match: { ...readingScope, recordedAt: { $gte: startOfMonth } } },
      { $group: { _id: null, totalM3: { $sum: '$consumptionM3' } } },
    ]),
    WaterTank.find({ organizationId: req.orgId, status: 'ACTIVE' }).select(
      'name tankCode capacityLitres currentQuantityLitres minThresholdLitres'
    ),
    WaterMeter.countDocuments({ organizationId: req.orgId, status: 'ACTIVE' }),
    Household.countDocuments({ organizationId: req.orgId, status: 'ACTIVE' }),
    Building.countDocuments({ organizationId: req.orgId, status: 'ACTIVE' }),
    LeakageAlert.countDocuments({
      organizationId: req.orgId,
      status: {
        $in: [ALERT_STATUSES.NEW, ALERT_STATUSES.ACKNOWLEDGED, ALERT_STATUSES.INVESTIGATING],
      },
    }),
    MaintenanceComplaint.countDocuments({
      organizationId: req.orgId,
      status: {
        $in: [
          COMPLAINT_STATUSES.SUBMITTED,
          COMPLAINT_STATUSES.ASSIGNED,
          COMPLAINT_STATUSES.IN_PROGRESS,
        ],
      },
    }),
    TankerRequest.countDocuments({
      organizationId: req.orgId,
      status: { $in: [TANKER_STATUSES.PENDING, TANKER_STATUSES.APPROVED, TANKER_STATUSES.SCHEDULED] },
    }),
    WaterBill.aggregate([
      { $match: { organizationId: orgObjectId } },
      {
        $group: {
          _id: null,
          totalBilled: { $sum: '$totalAmount' },
          totalCollected: { $sum: '$amountPaid' },
          outstandingAmount: {
            $sum: {
              $cond: [
                { $ne: ['$paymentStatus', PAYMENT_STATUSES.PAID] },
                { $subtract: ['$totalAmount', '$amountPaid'] },
                0,
              ],
            },
          },
          outstandingCount: {
            $sum: {
              $cond: [{ $ne: ['$paymentStatus', PAYMENT_STATUSES.PAID] }, 1, 0],
            },
          },
        },
      },
    ]),
    MeterReading.aggregate([
      { $match: { ...readingScope, recordedAt: { $gte: thirtyDaysAgo } } },
      {
        $group: {
          _id: { $dateToString: { format: '%Y-%m-%d', date: '$recordedAt' } },
          consumptionM3: { $sum: '$consumptionM3' },
        },
      },
      { $sort: { _id: 1 } },
    ]),
    MeterReading.aggregate([
      { $match: { ...readingScope, buildingId: { $ne: null } } },
      { $group: { _id: '$buildingId', consumptionM3: { $sum: '$consumptionM3' } } },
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
          consumptionM3: { $round: ['$consumptionM3', 2] },
        },
      },
      { $sort: { consumptionM3: -1 } },
    ]),
    scanBuildingWaterImbalance(req.orgId, 30, { dryRun: true }),
  ]);

  const totalAvailableWaterLitres = tanks.reduce((s, t) => s + t.currentQuantityLitres, 0);
  const totalTankCapacityLitres = tanks.reduce((s, t) => s + t.capacityLitres, 0);
  const billSummary = billingAgg[0] || {
    totalBilled: 0,
    totalCollected: 0,
    outstandingAmount: 0,
    outstandingCount: 0,
  };

  const measurableWastageM3 =
    imbalanceData.buildingImbalances.length > 0
      ? Number(
          imbalanceData.buildingImbalances
            .reduce((s, b) => s + b.unaccountedM3, 0)
            .toFixed(2)
        )
      : null;

  return sendSuccess(res, {
    message: 'Organization analytics retrieved',
    data: {
      metrics: {
        totalConsumptionM3: Number((consumptionTotalAgg[0]?.totalM3 || 0).toFixed(2)),
        monthlyConsumptionM3: Number((monthlyConsumptionAgg[0]?.totalM3 || 0).toFixed(2)),
        totalAvailableWaterLitres,
        totalTankCapacityLitres,
        activeMeters,
        registeredHouseholds,
        activeBuildings,
        measurableWastageM3,
        activeLeakageAlerts,
        openComplaints,
        pendingTankerRequests,
        totalBilledAmount: Number((billSummary.totalBilled || 0).toFixed(2)),
        outstandingBillAmount: Number((billSummary.outstandingAmount || 0).toFixed(2)),
        outstandingBillsCount: billSummary.outstandingCount || 0,
      },
      dailyTrend: dailyTrend.map((d) => ({
        date: d._id,
        consumptionM3: Number(d.consumptionM3.toFixed(2)),
      })),
      buildingUsage,
      tankLevels: tanks.map((t) => ({
        name: t.name,
        code: t.tankCode,
        currentLitres: t.currentQuantityLitres,
        capacityLitres: t.capacityLitres,
        utilizationPercent: t.utilizationPercent,
      })),
      buildingImbalances: imbalanceData.buildingImbalances,
    },
  });
});
