import mongoose from 'mongoose';
import { Building } from '../models/Building.js';
import { Household } from '../models/Household.js';
import { WaterMeter } from '../models/WaterMeter.js';
import { ApiError } from '../utils/ApiError.js';
import { sendSuccess } from '../utils/ApiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import {
  buildPaginationMeta,
  ensureString,
  escapeRegex,
  parsePagination,
} from '../utils/pagination.js';
import { recordAudit } from '../services/auditService.js';

export const listBuildings = asyncHandler(async (req, res) => {
  const { page, limit, skip, sort } = parsePagination(req.query, ['name', 'code', 'status']);
  const filter = { organizationId: req.orgId };
  const status = ensureString(req.query.status);
  const search = escapeRegex(req.query.search);
  if (status) filter.status = status;
  if (search) {
    filter.$or = [
      { name: { $regex: search, $options: 'i' } },
      { code: { $regex: search, $options: 'i' } },
    ];
  }

  const [buildings, total] = await Promise.all([
    Building.find(filter).sort(sort).skip(skip).limit(limit),
    Building.countDocuments(filter),
  ]);

  // Attach live household & meter counts per building
  const orgObjectId = new mongoose.Types.ObjectId(req.orgId);
  const buildingIds = buildings.map((b) => b._id);
  const [householdCounts, meterCounts] = await Promise.all([
    Household.aggregate([
      { $match: { organizationId: orgObjectId, buildingId: { $in: buildingIds } } },
      { $group: { _id: '$buildingId', count: { $sum: 1 } } },
    ]),
    WaterMeter.aggregate([
      { $match: { organizationId: orgObjectId, buildingId: { $in: buildingIds } } },
      { $group: { _id: '$buildingId', count: { $sum: 1 } } },
    ]),
  ]);

  const hMap = Object.fromEntries(householdCounts.map((x) => [x._id.toString(), x.count]));
  const mMap = Object.fromEntries(meterCounts.map((x) => [x._id.toString(), x.count]));

  const enriched = buildings.map((b) => ({
    ...b.toObject(),
    householdCount: hMap[b._id.toString()] || 0,
    meterCount: mMap[b._id.toString()] || 0,
  }));

  return sendSuccess(res, {
    message: 'Buildings fetched',
    data: enriched,
    meta: buildPaginationMeta({ total, page, limit }),
  });
});

export const createBuilding = asyncHandler(async (req, res) => {
  const { name, code, totalFloors, floors, address, location, status } = req.body;
  const generatedFloors =
    floors && floors.length > 0
      ? floors
      : Array.from({ length: totalFloors }, (_, i) => `Floor ${i + 1}`);

  const building = await Building.create({
    organizationId: req.orgId,
    name,
    code,
    totalFloors,
    floors: generatedFloors,
    address,
    location,
    status: status || 'ACTIVE',
  });

  await recordAudit({
    req,
    organizationId: req.orgId,
    action: 'BUILDING_CREATE',
    entityType: 'Building',
    entityId: building._id,
    summary: `Created building ${building.name} (${building.code}) with ${building.totalFloors} floors`,
  });

  return sendSuccess(res, {
    statusCode: 201,
    message: 'Building created successfully',
    data: building,
  });
});

export const updateBuilding = asyncHandler(async (req, res) => {
  const building = await Building.findOne({ _id: req.params.id, organizationId: req.orgId });
  if (!building) {
    throw new ApiError(404, 'Building not found');
  }

  const fields = ['name', 'code', 'totalFloors', 'floors', 'address', 'location', 'status'];
  for (const k of fields) {
    if (req.body[k] !== undefined) {
      building[k] = req.body[k];
    }
  }
  await building.save();

  await recordAudit({
    req,
    organizationId: req.orgId,
    action: 'BUILDING_UPDATE',
    entityType: 'Building',
    entityId: building._id,
    summary: `Updated building ${building.name}`,
  });

  return sendSuccess(res, {
    message: 'Building updated successfully',
    data: building,
  });
});
