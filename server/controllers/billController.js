import crypto from 'crypto';
import mongoose from 'mongoose';
import { NOTIFICATION_TYPES, PAYMENT_STATUSES, ROLES } from '../config/constants.js';
import { Household } from '../models/Household.js';
import { MeterReading } from '../models/MeterReading.js';
import { Organization } from '../models/Organization.js';
import { PaymentTransaction } from '../models/PaymentTransaction.js';
import { WaterBill } from '../models/WaterBill.js';
import { WaterMeter } from '../models/WaterMeter.js';
import { WaterTariff } from '../models/WaterTariff.js';
import { recordAudit } from '../services/auditService.js';
import { createNotification } from '../services/notificationService.js';
import { ApiError } from '../utils/ApiError.js';
import { sendSuccess } from '../utils/ApiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import {
  buildPaginationMeta,
  ensureString,
  escapeRegex,
  isValidObjectId,
  parsePagination,
} from '../utils/pagination.js';

const genBillCode = (period) =>
  `BILL-${period.replace('-', '')}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;

const resolveTariffForHousehold = (tariffs, household) => {
  if (!tariffs.length) return null;

  const bId = household.buildingId?.toString();
  const cType = household.connectionType;

  return (
    tariffs.find((t) => t.buildingId?.toString() === bId && t.connectionType === cType) ||
    tariffs.find((t) => t.buildingId?.toString() === bId && t.connectionType === 'ALL') ||
    tariffs.find((t) => !t.buildingId && t.connectionType === cType) ||
    tariffs.find((t) => !t.buildingId && t.connectionType === 'ALL') ||
    null
  );
};

const buildBillForHousehold = async ({
  organizationId,
  household,
  tariff,
  billingPeriod,
  dueDate,
  otherCharges,
  adjustments,
  notes,
  generatedBy,
}) => {
  const [yearStr, monthStr] = billingPeriod.split('-');
  const year = parseInt(yearStr, 10);
  const month = parseInt(monthStr, 10) - 1;
  const periodStart = new Date(Date.UTC(year, month, 1, 0, 0, 0));
  const periodEnd = new Date(Date.UTC(year, month + 1, 0, 23, 59, 59, 999));

  const meters = await WaterMeter.find({
    organizationId,
    householdId: household._id,
  }).select('_id currentReadingM3');
  const meterIds = meters.map((m) => m._id);

  const readings = await MeterReading.find({
    organizationId,
    recordedAt: { $gte: periodStart, $lte: periodEnd },
    $or: [
      { householdId: household._id },
      ...(meterIds.length ? [{ meterId: { $in: meterIds }, householdId: null }] : []),
    ],
  }).sort({ recordedAt: 1 });

  let previousReadingM3 = 0;
  let currentReadingM3 = 0;
  let totalConsumptionM3 = 0;

  if (readings.length > 0) {
    previousReadingM3 = readings[0].previousReadingM3;
    currentReadingM3 = readings[readings.length - 1].readingValueM3;
    totalConsumptionM3 = Number(
      readings.reduce((s, r) => s + r.consumptionM3, 0).toFixed(2)
    );
  } else {
    const activeMeter = meters[0] || null;
    previousReadingM3 = activeMeter ? activeMeter.currentReadingM3 : 0;
    currentReadingM3 = previousReadingM3;
  }

  const variableCharges = Number((totalConsumptionM3 * tariff.ratePerM3).toFixed(2));
  const fixedCharges = Number(tariff.fixedCharge.toFixed(2));
  const totalAmount = Math.max(
    0,
    Number((fixedCharges + variableCharges + otherCharges - adjustments).toFixed(2))
  );

  const bill = await WaterBill.create({
    organizationId,
    billCode: genBillCode(billingPeriod),
    householdId: household._id,
    buildingId: household.buildingId,
    billingPeriod,
    previousReadingM3,
    currentReadingM3,
    totalConsumptionM3,
    tariffId: tariff._id,
    tariffName: tariff.name,
    ratePerM3: tariff.ratePerM3,
    fixedCharges,
    variableCharges,
    otherCharges,
    adjustments,
    totalAmount,
    amountPaid: 0,
    dueDate: new Date(dueDate),
    paymentStatus: PAYMENT_STATUSES.UNPAID,
    generatedBy,
    notes,
  });

  if (household.residentUserId) {
    await createNotification({
      organizationId,
      recipientUserId: household.residentUserId,
      type: NOTIFICATION_TYPES.NEW_BILL,
      title: `New Water Bill (${billingPeriod})`,
      message: `Bill ${bill.billCode} generated for ${totalConsumptionM3} m³. Total due: ₹${totalAmount.toFixed(2)}.`,
      entityType: 'WaterBill',
      entityId: bill._id,
      severity: 'INFO',
    });
  }

  return bill;
};

export const listBills = asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePagination(req.query);
  const filter = { organizationId: req.orgId };

  if (req.user.role === ROLES.RESIDENT) {
    const myHouseholds = await Household.find({
      organizationId: req.orgId,
      residentUserId: req.user._id,
    }).select('_id');
    filter.householdId = { $in: myHouseholds.map((h) => h._id) };
  } else {
    const householdId = ensureString(req.query.householdId);
    const buildingId = ensureString(req.query.buildingId);
    if (householdId) {
      if (!isValidObjectId(householdId)) throw new ApiError(400, 'Invalid householdId');
      filter.householdId = householdId;
    }
    if (buildingId) {
      if (!isValidObjectId(buildingId)) throw new ApiError(400, 'Invalid buildingId');
      filter.buildingId = buildingId;
    }
  }

  const billingPeriod = ensureString(req.query.billingPeriod);
  const paymentStatus = ensureString(req.query.paymentStatus);
  const search = escapeRegex(req.query.search);

  if (billingPeriod) filter.billingPeriod = billingPeriod;
  if (paymentStatus) filter.paymentStatus = paymentStatus;
  if (search) {
    const regex = { $regex: search, $options: 'i' };
    const matchingHouseholds =
      req.user.role === ROLES.RESIDENT
        ? []
        : await Household.find({ organizationId: req.orgId, householdNumber: regex }).select('_id');
    filter.$or = [
      { billCode: regex },
      { billingPeriod: regex },
      ...(matchingHouseholds.length
        ? [{ householdId: { $in: matchingHouseholds.map((h) => h._id) } }]
        : []),
    ];
  }

  const [bills, total] = await Promise.all([
    WaterBill.find(filter)
      .populate('householdId', 'householdNumber floor')
      .populate('buildingId', 'name code')
      .sort({ billingPeriod: -1, createdAt: -1 })
      .skip(skip)
      .limit(limit),
    WaterBill.countDocuments(filter),
  ]);

  return sendSuccess(res, {
    message: 'Water bills fetched',
    data: bills,
    meta: buildPaginationMeta({ total, page, limit }),
  });
});

export const getBillById = asyncHandler(async (req, res) => {
  const bill = await WaterBill.findOne({ _id: req.params.id, organizationId: req.orgId })
    .populate('householdId', 'householdNumber floor occupantsCount connectionType residentUserId')
    .populate('buildingId', 'name code address')
    .populate('tariffId', 'name fixedCharge ratePerM3');

  if (!bill) throw new ApiError(404, 'Water bill not found');

  if (req.user.role === ROLES.RESIDENT) {
    const myHouseholds = await Household.find({
      organizationId: req.orgId,
      residentUserId: req.user._id,
    }).select('_id');
    const ownsHousehold = myHouseholds.some(
      (h) => h._id.toString() === bill.householdId?._id?.toString()
    );
    if (!ownsHousehold) {
      throw new ApiError(403, 'You can only view bills for your assigned household');
    }
  }

  const [organization, payments] = await Promise.all([
    Organization.findById(req.orgId).select('name code address city state postalCode contactEmail contactNumber'),
    PaymentTransaction.find({ organizationId: req.orgId, billId: bill._id })
      .populate('recordedBy', 'name role')
      .sort({ paidAt: -1 }),
  ]);

  return sendSuccess(res, {
    message: 'Bill details fetched',
    data: { bill, organization, payments },
  });
});

export const generateBills = asyncHandler(async (req, res) => {
  const { billingPeriod, householdId, dueDate, otherCharges = 0, adjustments = 0, notes = '' } =
    req.body;

  const tariffs = await WaterTariff.find({ organizationId: req.orgId, isActive: true }).sort({
    createdAt: -1,
  });

  if (householdId) {
    const household = await Household.findOne({ _id: householdId, organizationId: req.orgId });
    if (!household) throw new ApiError(404, 'Household not found');

    const existing = await WaterBill.findOne({
      organizationId: req.orgId,
      householdId,
      billingPeriod,
    });
    if (existing) {
      throw new ApiError(
        409,
        `A bill already exists for household ${household.householdNumber} in period ${billingPeriod}`
      );
    }

    const tariff = resolveTariffForHousehold(tariffs, household);
    if (!tariff) {
      throw new ApiError(
        400,
        'No active water tariff found matching this household. Please configure a tariff first.'
      );
    }

    const bill = await buildBillForHousehold({
      organizationId: req.orgId,
      household,
      tariff,
      billingPeriod,
      dueDate,
      otherCharges,
      adjustments,
      notes,
      generatedBy: req.user._id,
    });

    await recordAudit({
      req,
      organizationId: req.orgId,
      action: 'BILL_GENERATE',
      entityType: 'WaterBill',
      entityId: bill._id,
      summary: `Generated bill ${bill.billCode} for ${household.householdNumber} (${billingPeriod})`,
    });

    return sendSuccess(res, {
      statusCode: 201,
      message: 'Water bill generated successfully',
      data: bill,
    });
  }

  // Bulk generate for all active households in organization, validating tariffs upfront before writing
  const households = await Household.find({ organizationId: req.orgId, status: 'ACTIVE' });
  if (!households.length) {
    throw new ApiError(400, 'No active households found in organization');
  }

  const existingBills = await WaterBill.find({
    organizationId: req.orgId,
    billingPeriod,
  }).select('householdId');
  const billedSet = new Set(existingBills.map((b) => b.householdId.toString()));

  const skipped = [];
  const toBill = [];
  for (const h of households) {
    if (billedSet.has(h._id.toString())) {
      skipped.push(h.householdNumber);
      continue;
    }
    const tariff = resolveTariffForHousehold(tariffs, h);
    if (!tariff) {
      throw new ApiError(
        400,
        `No active water tariff found for household ${h.householdNumber} (${h.connectionType}). Configure a tariff before bulk billing.`
      );
    }
    toBill.push({ household: h, tariff });
  }

  const created = [];
  for (const { household, tariff } of toBill) {
    const bill = await buildBillForHousehold({
      organizationId: req.orgId,
      household,
      tariff,
      billingPeriod,
      dueDate,
      otherCharges,
      adjustments,
      notes,
      generatedBy: req.user._id,
    });
    created.push(bill);
  }

  await recordAudit({
    req,
    organizationId: req.orgId,
    action: 'BILL_BULK_GENERATE',
    entityType: 'WaterBill',
    summary: `Bulk billing for ${billingPeriod}: ${created.length} created, ${skipped.length} skipped (already billed)`,
  });

  return sendSuccess(res, {
    statusCode: created.length > 0 ? 201 : 200,
    message: `Billing run finished: ${created.length} bill(s) generated, ${skipped.length} skipped`,
    data: { createdCount: created.length, skippedCount: skipped.length, skippedHouseholds: skipped },
  });
});

export const markOverdueBills = asyncHandler(async (req, res) => {
  const result = await WaterBill.updateMany(
    {
      organizationId: new mongoose.Types.ObjectId(req.orgId),
      dueDate: { $lt: new Date() },
      paymentStatus: { $in: [PAYMENT_STATUSES.UNPAID, PAYMENT_STATUSES.PARTIALLY_PAID] },
    },
    { $set: { paymentStatus: PAYMENT_STATUSES.OVERDUE } }
  );

  return sendSuccess(res, {
    message: `Marked ${result.modifiedCount} bill(s) as overdue`,
    data: { modifiedCount: result.modifiedCount },
  });
});
