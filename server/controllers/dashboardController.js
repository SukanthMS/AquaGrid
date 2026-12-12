import mongoose from 'mongoose';
import {
  ALERT_STATUSES,
  COMPLAINT_STATUSES,
  DISTRIBUTION_STATUSES,
  PAYMENT_STATUSES,
  ROLES,
  TANKER_STATUSES,
} from '../config/constants.js';
import { AuditLog } from '../models/AuditLog.js';
import { Building } from '../models/Building.js';
import { Household } from '../models/Household.js';
import { HouseholdAssignmentRequest } from '../models/HouseholdAssignmentRequest.js';
import { LeakageAlert } from '../models/LeakageAlert.js';
import { MaintenanceComplaint } from '../models/MaintenanceComplaint.js';
import { MaintenanceTask } from '../models/MaintenanceTask.js';
import { MeterReading } from '../models/MeterReading.js';
import { Notification } from '../models/Notification.js';
import { Organization } from '../models/Organization.js';
import { ShortageIncident } from '../models/ShortageIncident.js';
import { TankerRequest } from '../models/TankerRequest.js';
import { User } from '../models/User.js';
import { WaterBill } from '../models/WaterBill.js';
import { WaterDistribution } from '../models/WaterDistribution.js';
import { WaterMeter } from '../models/WaterMeter.js';
import { WaterTank } from '../models/WaterTank.js';
import { sendSuccess } from '../utils/ApiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const getRoleDashboard = asyncHandler(async (req, res) => {
  const { role, organizationId, _id: userId } = req.user;

  const unreadNotifications = await Notification.countDocuments({
    recipientUserId: userId,
    isRead: false,
  });

  if (role === ROLES.SUPER_ADMIN) {
    const [totalOrganizations, activeOrganizations, totalUsers, recentActivities] =
      await Promise.all([
        Organization.countDocuments(),
        Organization.countDocuments({ status: 'ACTIVE' }),
        User.countDocuments(),
        AuditLog.find().sort({ createdAt: -1 }).limit(8).populate('organizationId', 'name code'),
      ]);

    return sendSuccess(res, {
      message: 'Super Admin dashboard fetched',
      data: {
        role,
        unreadNotifications,
        stats: { totalOrganizations, activeOrganizations, totalUsers },
        recentActivities,
      },
    });
  }

  const orgObjectId = new mongoose.Types.ObjectId(organizationId);
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
  const startOfPrevMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const endOfPrevMonth = new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59, 999);

  const org = await Organization.findById(organizationId).select('name code type status city state');

  if (role === ROLES.ORG_ADMIN) {
    const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    const sixMonthsAgo = new Date(now.getFullYear(), now.getMonth() - 5, 1);

    const [
      todayCons,
      monthCons,
      tanks,
      activeHouseholds,
      activeBuildings,
      activeAlerts,
      openComplaints,
      billsAgg,
      activeMembers,
      recentActivities,
      recentAlerts,
      latestComplaints,
      upcomingDistributions,
      dailyTrendAgg,
      monthlyTrendAgg,
      buildingUsageAgg,
      pendingAssignmentRequests,
      pendingAssignmentCount,
    ] = await Promise.all([
      MeterReading.aggregate([
        { $match: { organizationId: orgObjectId, recordedAt: { $gte: startOfToday } } },
        { $group: { _id: null, total: { $sum: '$consumptionM3' } } },
      ]),
      MeterReading.aggregate([
        { $match: { organizationId: orgObjectId, recordedAt: { $gte: startOfMonth } } },
        { $group: { _id: null, total: { $sum: '$consumptionM3' } } },
      ]),
      WaterTank.find({ organizationId, status: 'ACTIVE' }).select(
        'name tankCode capacityLitres currentQuantityLitres'
      ),
      Household.countDocuments({ organizationId, status: 'ACTIVE' }),
      Building.countDocuments({ organizationId, status: 'ACTIVE' }),
      LeakageAlert.countDocuments({
        organizationId,
        status: {
          $in: [ALERT_STATUSES.NEW, ALERT_STATUSES.ACKNOWLEDGED, ALERT_STATUSES.INVESTIGATING],
        },
      }),
      MaintenanceComplaint.countDocuments({
        organizationId,
        status: {
          $in: [
            COMPLAINT_STATUSES.SUBMITTED,
            COMPLAINT_STATUSES.ASSIGNED,
            COMPLAINT_STATUSES.IN_PROGRESS,
          ],
        },
      }),
      WaterBill.aggregate([
        {
          $match: {
            organizationId: orgObjectId,
            paymentStatus: { $ne: PAYMENT_STATUSES.PAID },
          },
        },
        {
          $group: {
            _id: null,
            amount: { $sum: { $subtract: ['$totalAmount', '$amountPaid'] } },
            count: { $sum: 1 },
          },
        },
      ]),
      User.countDocuments({ organizationId, status: 'ACTIVE' }),
      AuditLog.find({ organizationId }).sort({ createdAt: -1 }).limit(6),
      LeakageAlert.find({ organizationId }).sort({ detectedAt: -1 }).limit(6),
      MaintenanceComplaint.find({ organizationId })
        .sort({ createdAt: -1 })
        .limit(6)
        .select('complaintCode category priority status locationDescription createdAt'),
      WaterDistribution.find({
        organizationId,
        status: {
          $in: [
            DISTRIBUTION_STATUSES.PLANNED,
            DISTRIBUTION_STATUSES.APPROVED,
            DISTRIBUTION_STATUSES.IN_PROGRESS,
          ],
        },
      })
        .populate('sourceTankId', 'name')
        .populate('destinationBuildingId', 'name')
        .sort({ distributionDate: 1 })
        .limit(6),
      MeterReading.aggregate([
        { $match: { organizationId: orgObjectId, recordedAt: { $gte: thirtyDaysAgo } } },
        {
          $group: {
            _id: { $dateToString: { format: '%Y-%m-%d', date: '$recordedAt' } },
            consumptionM3: { $sum: '$consumptionM3' },
          },
        },
        { $sort: { _id: 1 } },
      ]),
      MeterReading.aggregate([
        { $match: { organizationId: orgObjectId, recordedAt: { $gte: sixMonthsAgo } } },
        {
          $group: {
            _id: { $dateToString: { format: '%Y-%m', date: '$recordedAt' } },
            consumptionM3: { $sum: '$consumptionM3' },
          },
        },
        { $sort: { _id: 1 } },
      ]),
      MeterReading.aggregate([
        { $match: { organizationId: orgObjectId, buildingId: { $ne: null } } },
        { $group: { _id: '$buildingId', consumptionM3: { $sum: '$consumptionM3' } } },
        {
          $lookup: {
            from: 'buildings',
            localField: '_id',
            foreignField: '_id',
            as: 'b',
          },
        },
        { $unwind: '$b' },
        { $project: { name: '$b.name', consumptionM3: { $round: ['$consumptionM3', 2] } } },
        { $sort: { consumptionM3: -1 } },
      ]),
      HouseholdAssignmentRequest.find({ organizationId, status: 'PENDING' })
        .populate('residentUserId', 'name email')
        .populate('buildingId', 'name code')
        .sort({ createdAt: -1 })
        .limit(5),
      HouseholdAssignmentRequest.countDocuments({ organizationId, status: 'PENDING' }),
    ]);

    return sendSuccess(res, {
      message: 'Organization dashboard fetched',
      data: {
        role,
        organization: org,
        unreadNotifications,
        stats: {
          consumptionTodayM3: Number((todayCons[0]?.total || 0).toFixed(2)),
          monthlyConsumptionM3: Number((monthCons[0]?.total || 0).toFixed(2)),
          availableWaterLitres: tanks.reduce((s, t) => s + t.currentQuantityLitres, 0),
          totalTankCapacityLitres: tanks.reduce((s, t) => s + t.capacityLitres, 0),
          activeHouseholds,
          activeBuildings,
          activeAlerts,
          openComplaints,
          outstandingBillAmount: Number((billsAgg[0]?.amount || 0).toFixed(2)),
          unpaidBillsCount: billsAgg[0]?.count || 0,
          activeMembers,
          pendingAssignmentCount,
        },
        charts: {
          dailyTrend: dailyTrendAgg.map((d) => ({
            date: d._id,
            consumptionM3: Number(d.consumptionM3.toFixed(2)),
          })),
          monthlyTrend: monthlyTrendAgg.map((m) => ({
            month: m._id,
            consumptionM3: Number(m.consumptionM3.toFixed(2)),
          })),
          buildingUsage: buildingUsageAgg,
          tankLevels: tanks.map((t) => ({
            name: t.name,
            currentLitres: t.currentQuantityLitres,
            capacityLitres: t.capacityLitres,
            utilizationPercent: t.utilizationPercent,
          })),
        },
        recentActivities,
        recentAlerts,
        latestComplaints,
        upcomingDistributions,
        pendingAssignmentRequests,
      },
    });
  }

  if (role === ROLES.WATER_MANAGER) {
    const [
      tanks,
      pendingDistributions,
      completedDistAgg,
      activeAlerts,
      pendingTankers,
      recentReadings,
      recentActivities,
      recentAlerts,
    ] = await Promise.all([
      WaterTank.find({ organizationId, status: 'ACTIVE' }).select(
        'name tankCode capacityLitres currentQuantityLitres minThresholdLitres'
      ),
      WaterDistribution.countDocuments({
        organizationId,
        status: {
          $in: [
            DISTRIBUTION_STATUSES.PLANNED,
            DISTRIBUTION_STATUSES.APPROVED,
            DISTRIBUTION_STATUSES.IN_PROGRESS,
          ],
        },
      }),
      WaterDistribution.aggregate([
        {
          $match: {
            organizationId: orgObjectId,
            status: DISTRIBUTION_STATUSES.COMPLETED,
          },
        },
        {
          $group: {
            _id: null,
            totalLitres: { $sum: '$distributedLitres' },
            count: { $sum: 1 },
          },
        },
      ]),
      LeakageAlert.countDocuments({
        organizationId,
        status: {
          $in: [ALERT_STATUSES.NEW, ALERT_STATUSES.ACKNOWLEDGED, ALERT_STATUSES.INVESTIGATING],
        },
      }),
      TankerRequest.countDocuments({
        organizationId,
        status: { $in: [TANKER_STATUSES.PENDING, TANKER_STATUSES.APPROVED] },
      }),
      MeterReading.find({ organizationId })
        .populate('meterId', 'meterCode')
        .sort({ recordedAt: -1 })
        .limit(6),
      AuditLog.find({ organizationId }).sort({ createdAt: -1 }).limit(6),
      LeakageAlert.find({
        organizationId,
        status: {
          $in: [ALERT_STATUSES.NEW, ALERT_STATUSES.ACKNOWLEDGED, ALERT_STATUSES.INVESTIGATING],
        },
      })
        .sort({ detectedAt: -1 })
        .limit(5),
    ]);

    return sendSuccess(res, {
      message: 'Water manager dashboard fetched',
      data: {
        role,
        organization: org,
        unreadNotifications,
        stats: {
          availableWaterLitres: tanks.reduce((s, t) => s + t.currentQuantityLitres, 0),
          totalTankCapacityLitres: tanks.reduce((s, t) => s + t.capacityLitres, 0),
          totalSuppliedLitres: completedDistAgg[0]?.totalLitres || 0,
          completedDistributions: completedDistAgg[0]?.count || 0,
          pendingDistributions,
          activeAlerts,
          pendingTankers,
        },
        tanks: tanks.map((t) => ({
          _id: t._id,
          name: t.name,
          tankCode: t.tankCode,
          currentQuantityLitres: t.currentQuantityLitres,
          capacityLitres: t.capacityLitres,
          utilizationPercent: t.utilizationPercent,
        })),
        recentReadings,
        recentActivities,
        recentAlerts,
      },
    });
  }

  if (role === ROLES.MAINTENANCE_STAFF) {
    const [
      assignedTasks,
      inProgressTasks,
      completedTasks,
      openComplaints,
      highPriorityComplaints,
      assignedItems,
      highPriorityItems,
    ] = await Promise.all([
      MaintenanceTask.countDocuments({ organizationId, assignedStaffId: userId, status: 'ASSIGNED' }),
      MaintenanceTask.countDocuments({ organizationId, assignedStaffId: userId, status: 'IN_PROGRESS' }),
      MaintenanceTask.countDocuments({ organizationId, assignedStaffId: userId, status: 'COMPLETED' }),
      MaintenanceComplaint.countDocuments({
        organizationId,
        status: { $in: [COMPLAINT_STATUSES.SUBMITTED, COMPLAINT_STATUSES.ASSIGNED] },
      }),
      MaintenanceComplaint.countDocuments({
        organizationId,
        priority: { $in: ['HIGH', 'CRITICAL'] },
        status: {
          $in: [
            COMPLAINT_STATUSES.SUBMITTED,
            COMPLAINT_STATUSES.ASSIGNED,
            COMPLAINT_STATUSES.IN_PROGRESS,
          ],
        },
      }),
      MaintenanceComplaint.find({ organizationId, assignedStaffId: userId })
        .sort({ createdAt: -1 })
        .limit(8),
      MaintenanceComplaint.find({
        organizationId,
        priority: { $in: ['HIGH', 'CRITICAL'] },
        status: {
          $in: [
            COMPLAINT_STATUSES.SUBMITTED,
            COMPLAINT_STATUSES.ASSIGNED,
            COMPLAINT_STATUSES.IN_PROGRESS,
          ],
        },
      })
        .sort({ createdAt: -1 })
        .limit(5),
    ]);

    return sendSuccess(res, {
      message: 'Maintenance dashboard fetched',
      data: {
        role,
        organization: org,
        unreadNotifications,
        stats: {
          assignedTasks,
          inProgressTasks,
          completedTasks,
          openComplaints,
          highPriorityComplaints,
        },
        assignedItems,
        highPriorityItems,
      },
    });
  }

  // RESIDENT dashboard
  const household = await Household.findOne({
    organizationId,
    residentUserId: userId,
  }).populate('buildingId', 'name code');

  const shortageNotices = await ShortageIncident.find({ organizationId, status: 'ACTIVE' })
    .sort({ startedAt: -1 })
    .limit(4);

  if (!household) {
    const pendingRequest = await HouseholdAssignmentRequest.findOne({
      organizationId,
      residentUserId: userId,
      status: 'PENDING',
    })
      .populate('buildingId', 'name code')
      .sort({ createdAt: -1 });

    const latestRejected = !pendingRequest
      ? await HouseholdAssignmentRequest.findOne({
          organizationId,
          residentUserId: userId,
          status: 'REJECTED',
        })
          .populate('buildingId', 'name code')
          .sort({ reviewedAt: -1 })
      : null;

    return sendSuccess(res, {
      message: 'Resident onboarding status fetched',
      data: {
        role,
        organization: org,
        unreadNotifications,
        assignmentStatus: pendingRequest ? 'PENDING_APPROVAL' : 'UNASSIGNED',
        pendingAssignmentRequest: pendingRequest,
        lastRejectedRequest: latestRejected,
        household: null,
        meter: null,
        stats: null,
        latestBill: null,
        recentReadings: [],
        shortageNotices,
      },
    });
  }

  const linkedMeters = await WaterMeter.find({
    organizationId,
    householdId: household._id,
  }).select('meterCode serialNumber meterType currentReadingM3 initialReadingM3 status lastReadingAt');

  const primaryMeter =
    linkedMeters.find((m) => m.status === 'ACTIVE') || linkedMeters[0] || null;
  const meterIds = linkedMeters.map((m) => m._id);

  const readingFilter = {
    organizationId: orgObjectId,
    $or: [
      { householdId: household._id },
      ...(meterIds.length
        ? [{ meterId: { $in: meterIds }, householdId: { $in: [household._id, null] } }]
        : []),
    ],
  };

  const sixMonthsAgoRes = new Date(now.getFullYear(), now.getMonth() - 5, 1);

  const [
    curMonthReadings,
    prevMonthReadings,
    latestBill,
    activeComplaints,
    activeComplaintsList,
    recentReadings,
    monthlySeriesAgg,
  ] = await Promise.all([
    MeterReading.find({
      ...readingFilter,
      recordedAt: { $gte: startOfMonth },
    })
      .select('readingValueM3 previousReadingM3 consumptionM3')
      .lean(),
    MeterReading.find({
      ...readingFilter,
      recordedAt: { $gte: startOfPrevMonth, $lte: endOfPrevMonth },
    })
      .select('readingValueM3 previousReadingM3 consumptionM3')
      .lean(),
    WaterBill.findOne({ organizationId, householdId: household._id }).sort({
      billingPeriod: -1,
      createdAt: -1,
    }),
    MaintenanceComplaint.countDocuments({
      organizationId,
      $or: [{ reporterUserId: userId }, { householdId: household._id }],
      status: {
        $in: [
          COMPLAINT_STATUSES.SUBMITTED,
          COMPLAINT_STATUSES.ASSIGNED,
          COMPLAINT_STATUSES.IN_PROGRESS,
        ],
      },
    }),
    MaintenanceComplaint.find({
      organizationId,
      $or: [{ reporterUserId: userId }, { householdId: household._id }],
      status: {
        $in: [
          COMPLAINT_STATUSES.SUBMITTED,
          COMPLAINT_STATUSES.ASSIGNED,
          COMPLAINT_STATUSES.IN_PROGRESS,
        ],
      },
    })
      .sort({ createdAt: -1 })
      .limit(5)
      .select('complaintCode category priority status locationDescription createdAt'),
    MeterReading.find(readingFilter)
      .populate('meterId', 'meterCode serialNumber')
      .sort({ recordedAt: -1 })
      .limit(6),
    MeterReading.aggregate([
      { $match: { ...readingFilter, recordedAt: { $gte: sixMonthsAgoRes } } },
      {
        $group: {
          _id: { $dateToString: { format: '%Y-%m', date: '$recordedAt' } },
          consumptionM3: { $sum: '$consumptionM3' },
        },
      },
      { $sort: { _id: 1 } },
    ]),
  ]);

  const sumPeriodUsage = (docs) =>
    Number(
      docs
        .reduce((sum, r) => {
          const delta =
            typeof r.readingValueM3 === 'number' &&
            typeof r.previousReadingM3 === 'number' &&
            r.readingValueM3 >= r.previousReadingM3
              ? r.readingValueM3 - r.previousReadingM3
              : r.consumptionM3 || 0;
          return sum + delta;
        }, 0)
        .toFixed(2)
    );

  return sendSuccess(res, {
    message: 'Resident dashboard fetched',
    data: {
      role,
      organization: org,
      unreadNotifications,
      assignmentStatus: 'ASSIGNED',
      pendingAssignmentRequest: null,
      household,
      meter: primaryMeter,
      stats: {
        currentMonthUsageM3: sumPeriodUsage(curMonthReadings),
        previousMonthUsageM3: sumPeriodUsage(prevMonthReadings),
        latestBillAmount: latestBill ? latestBill.totalAmount : 0,
        latestBillStatus: latestBill ? latestBill.paymentStatus : null,
        activeComplaints,
      },
      latestBill,
      recentReadings,
      activeComplaintsList,
      monthlySeries: monthlySeriesAgg.map((m) => ({
        month: m._id,
        consumptionM3: Number(m.consumptionM3.toFixed(2)),
      })),
      shortageNotices,
    },
  });
});
