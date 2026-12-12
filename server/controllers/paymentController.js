import crypto from 'crypto';
import { NOTIFICATION_TYPES, PAYMENT_STATUSES, ROLES } from '../config/constants.js';
import { runInTransaction } from '../config/db.js';
import { Household } from '../models/Household.js';
import { PaymentTransaction } from '../models/PaymentTransaction.js';
import { WaterBill } from '../models/WaterBill.js';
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

const genTxnCode = () => `TXN-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;

export const listPayments = asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePagination(req.query);
  const filter = { organizationId: req.orgId };

  if (req.user.role === ROLES.RESIDENT) {
    const myHouseholds = await Household.find({
      organizationId: req.orgId,
      residentUserId: req.user._id,
    }).select('_id');
    filter.householdId = { $in: myHouseholds.map((h) => h._id) };
  } else {
    const billId = ensureString(req.query.billId);
    if (billId) {
      if (!isValidObjectId(billId)) throw new ApiError(400, 'Invalid billId');
      filter.billId = billId;
    }
  }

  const search = escapeRegex(req.query.search);
  if (search) {
    const regex = { $regex: search, $options: 'i' };
    const [matchingHouseholds, matchingBills] = await Promise.all([
      Household.find({ organizationId: req.orgId, householdNumber: regex }).select('_id'),
      WaterBill.find({ organizationId: req.orgId, $or: [{ billCode: regex }, { billingPeriod: regex }] }).select('_id'),
    ]);
    filter.$or = [
      { transactionCode: regex },
      { referenceNumber: regex },
      ...(matchingHouseholds.length ? [{ householdId: { $in: matchingHouseholds.map((h) => h._id) } }] : []),
      ...(matchingBills.length ? [{ billId: { $in: matchingBills.map((b) => b._id) } }] : []),
    ];
  }

  const [payments, total] = await Promise.all([
    PaymentTransaction.find(filter)
      .populate('billId', 'billCode billingPeriod totalAmount paymentStatus')
      .populate('householdId', 'householdNumber')
      .populate('recordedBy', 'name role')
      .sort({ paidAt: -1 })
      .skip(skip)
      .limit(limit),
    PaymentTransaction.countDocuments(filter),
  ]);

  return sendSuccess(res, {
    message: 'Payment transactions fetched',
    data: payments,
    meta: buildPaginationMeta({ total, page, limit }),
  });
});

export const recordPayment = asyncHandler(async (req, res) => {
  const { billId, amount, paymentMethod, referenceNumber, notes } = req.body;
  const amountNum = Number(Number(amount).toFixed(2));
  if (!Number.isFinite(amountNum) || amountNum <= 0) {
    throw new ApiError(400, 'Payment amount must be greater than zero');
  }

  const result = await runInTransaction(async (session) => {
    const bill = await WaterBill.findOne({ _id: billId, organizationId: req.orgId }).session(session);
    if (!bill) throw new ApiError(404, 'Water bill not found');
    if (bill.paymentStatus === PAYMENT_STATUSES.PAID) {
      throw new ApiError(400, 'This bill is already fully paid');
    }

    const remaining = Number((bill.totalAmount - bill.amountPaid).toFixed(2));
    if (amountNum > remaining + 0.001) {
      throw new ApiError(
        400,
        `Payment amount (₹${amountNum}) exceeds remaining balance (₹${remaining})`
      );
    }

    // Atomic conditional increment protects against concurrent overpayment races
    const incremented = await WaterBill.findOneAndUpdate(
      {
        _id: bill._id,
        organizationId: req.orgId,
        paymentStatus: { $ne: PAYMENT_STATUSES.PAID },
        $expr: { $lte: [{ $add: ['$amountPaid', amountNum] }, { $add: ['$totalAmount', 0.01] }] },
      },
      { $inc: { amountPaid: amountNum } },
      { new: true, session }
    );

    if (!incremented) {
      throw new ApiError(409, 'Payment exceeded remaining balance due to a concurrent transaction');
    }

    const clampedPaid = Math.min(incremented.totalAmount, Number(incremented.amountPaid.toFixed(2)));
    const newStatus =
      clampedPaid >= incremented.totalAmount - 0.01
        ? PAYMENT_STATUSES.PAID
        : PAYMENT_STATUSES.PARTIALLY_PAID;

    const updatedBill = await WaterBill.findByIdAndUpdate(
      incremented._id,
      { $set: { amountPaid: clampedPaid, paymentStatus: newStatus } },
      { new: true, session }
    );

    const [txn] = await PaymentTransaction.create(
      [
        {
          organizationId: req.orgId,
          transactionCode: genTxnCode(),
          billId: updatedBill._id,
          householdId: updatedBill.householdId,
          amount: amountNum,
          paymentMethod,
          referenceNumber,
          paidAt: new Date(),
          recordedBy: req.user._id,
          notes,
        },
      ],
      session ? { session } : {}
    );

    return { txn, bill: updatedBill };
  });

  await recordAudit({
    req,
    organizationId: req.orgId,
    action: 'PAYMENT_RECORD',
    entityType: 'PaymentTransaction',
    entityId: result.txn._id,
    summary: `Recorded ₹${amountNum} (${paymentMethod}) for bill ${result.bill.billCode} -> ${result.bill.paymentStatus}`,
  });

  const hh = await Household.findById(result.bill.householdId).select('residentUserId');
  if (hh?.residentUserId) {
    await createNotification({
      organizationId: req.orgId,
      recipientUserId: hh.residentUserId,
      type: NOTIFICATION_TYPES.PAYMENT_CONFIRMATION,
      title: 'Water Bill Payment Recorded',
      message: `Payment of ₹${amountNum.toFixed(2)} received for bill ${result.bill.billCode}. Status: ${result.bill.paymentStatus}.`,
      entityType: 'PaymentTransaction',
      entityId: result.txn._id,
      severity: 'INFO',
    });
  }

  return sendSuccess(res, {
    statusCode: 201,
    message: 'Payment recorded successfully',
    data: result,
  });
});
