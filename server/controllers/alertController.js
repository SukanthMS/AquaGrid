import { ALERT_STATUSES } from '../config/constants.js';
import { LeakageAlert } from '../models/LeakageAlert.js';
import { scanBuildingWaterImbalance } from '../services/anomalyService.js';
import { recordAudit } from '../services/auditService.js';
import { ApiError } from '../utils/ApiError.js';
import { sendSuccess } from '../utils/ApiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { buildPaginationMeta, parsePagination } from '../utils/pagination.js';

export const listAlerts = asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePagination(req.query);
  const filter = { organizationId: req.orgId };
  if (req.query.status) filter.status = req.query.status;
  if (req.query.severity) filter.severity = req.query.severity;
  if (req.query.category) filter.category = req.query.category;
  if (req.query.buildingId) filter.buildingId = req.query.buildingId;

  const [alerts, total] = await Promise.all([
    LeakageAlert.find(filter)
      .populate('buildingId', 'name code')
      .populate('householdId', 'householdNumber')
      .populate('meterId', 'meterCode')
      .populate('tankId', 'name tankCode')
      .populate('acknowledgedBy', 'name role')
      .sort({ detectedAt: -1 })
      .skip(skip)
      .limit(limit),
    LeakageAlert.countDocuments(filter),
  ]);

  return sendSuccess(res, {
    message: 'Leakage & anomaly alerts fetched',
    data: alerts,
    meta: buildPaginationMeta({ total, page, limit }),
  });
});

export const updateAlertStatus = asyncHandler(async (req, res) => {
  const { status, resolutionNotes = '' } = req.body;
  if (!Object.values(ALERT_STATUSES).includes(status)) {
    throw new ApiError(400, 'Invalid alert status');
  }

  const alert = await LeakageAlert.findOne({ _id: req.params.id, organizationId: req.orgId });
  if (!alert) throw new ApiError(404, 'Alert not found');

  alert.status = status;
  if (resolutionNotes) alert.resolutionNotes = resolutionNotes;
  if (status === ALERT_STATUSES.ACKNOWLEDGED || !alert.acknowledgedBy) {
    alert.acknowledgedBy = req.user._id;
    alert.acknowledgedAt = new Date();
  }
  await alert.save();

  await recordAudit({
    req,
    organizationId: req.orgId,
    action: 'ALERT_STATUS_UPDATE',
    entityType: 'LeakageAlert',
    entityId: alert._id,
    summary: `Updated alert ${alert.alertCode} to ${status}`,
  });

  const populated = await LeakageAlert.findById(alert._id)
    .populate('buildingId', 'name code')
    .populate('householdId', 'householdNumber')
    .populate('meterId', 'meterCode')
    .populate('tankId', 'name tankCode')
    .populate('acknowledgedBy', 'name role');

  return sendSuccess(res, {
    message: `Alert updated to ${status}`,
    data: populated,
  });
});

export const runAnomalyScan = asyncHandler(async (req, res) => {
  const days = Math.min(90, Math.max(1, parseInt(req.body?.days || '7', 10)));
  const result = await scanBuildingWaterImbalance(req.orgId, days);

  await recordAudit({
    req,
    organizationId: req.orgId,
    action: 'ANOMALY_SCAN_RUN',
    entityType: 'LeakageAlert',
    summary: `Ran building imbalance scan (${days} days): ${result.generatedAlerts.length} new alert(s)`,
  });

  return sendSuccess(res, {
    message: `Anomaly scan completed (${result.generatedAlerts.length} new alert(s))`,
    data: result,
  });
});
