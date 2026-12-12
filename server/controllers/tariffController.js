import { Building } from '../models/Building.js';
import { WaterTariff } from '../models/WaterTariff.js';
import { recordAudit } from '../services/auditService.js';
import { ApiError } from '../utils/ApiError.js';
import { sendSuccess } from '../utils/ApiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const listTariffs = asyncHandler(async (req, res) => {
  const tariffs = await WaterTariff.find({ organizationId: req.orgId })
    .populate('buildingId', 'name code')
    .sort({ createdAt: -1 });

  return sendSuccess(res, {
    message: 'Water tariffs fetched',
    data: tariffs,
  });
});

export const createTariff = asyncHandler(async (req, res) => {
  const { name, buildingId, connectionType, fixedCharge, ratePerM3, isActive } = req.body;
  if (buildingId) {
    const b = await Building.findOne({ _id: buildingId, organizationId: req.orgId });
    if (!b) throw new ApiError(404, 'Building not found in your organization');
  }

  const tariff = await WaterTariff.create({
    organizationId: req.orgId,
    name,
    buildingId: buildingId || null,
    connectionType,
    fixedCharge,
    ratePerM3,
    isActive,
  });

  await recordAudit({
    req,
    organizationId: req.orgId,
    action: 'TARIFF_CREATE',
    entityType: 'WaterTariff',
    entityId: tariff._id,
    summary: `Created tariff "${name}" (Fixed: ${fixedCharge}, Rate/m³: ${ratePerM3})`,
  });

  const populated = await WaterTariff.findById(tariff._id).populate('buildingId', 'name code');
  return sendSuccess(res, {
    statusCode: 201,
    message: 'Water tariff created',
    data: populated,
  });
});

export const updateTariff = asyncHandler(async (req, res) => {
  const tariff = await WaterTariff.findOne({ _id: req.params.id, organizationId: req.orgId });
  if (!tariff) throw new ApiError(404, 'Tariff not found');

  if (req.body.buildingId) {
    const b = await Building.findOne({ _id: req.body.buildingId, organizationId: req.orgId });
    if (!b) throw new ApiError(404, 'Building not found in your organization');
  }

  const fields = ['name', 'buildingId', 'connectionType', 'fixedCharge', 'ratePerM3', 'isActive'];
  for (const k of fields) {
    if (req.body[k] !== undefined) tariff[k] = req.body[k];
  }
  await tariff.save();

  await recordAudit({
    req,
    organizationId: req.orgId,
    action: 'TARIFF_UPDATE',
    entityType: 'WaterTariff',
    entityId: tariff._id,
    summary: `Updated tariff "${tariff.name}"`,
  });

  return sendSuccess(res, { message: 'Tariff updated', data: tariff });
});
