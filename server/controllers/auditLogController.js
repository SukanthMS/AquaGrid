import { ROLES } from '../config/constants.js';
import { AuditLog } from '../models/AuditLog.js';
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

export const listAuditLogs = asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePagination(req.query);
  const filter = {};

  if (req.user.role === ROLES.SUPER_ADMIN) {
    const orgId = ensureString(req.query.organizationId);
    if (orgId) {
      if (!isValidObjectId(orgId)) throw new ApiError(400, 'Invalid organizationId');
      filter.organizationId = orgId;
    }
  } else {
    filter.organizationId = req.orgId;
  }

  const entityType = ensureString(req.query.entityType);
  if (entityType) filter.entityType = entityType;

  const action = escapeRegex(req.query.action);
  if (action) filter.action = { $regex: action, $options: 'i' };

  const search = escapeRegex(req.query.search);
  if (search) {
    filter.$or = [
      { summary: { $regex: search, $options: 'i' } },
      { userName: { $regex: search, $options: 'i' } },
      { action: { $regex: search, $options: 'i' } },
    ];
  }

  const [logs, total] = await Promise.all([
    AuditLog.find(filter)
      .populate('organizationId', 'name code')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit),
    AuditLog.countDocuments(filter),
  ]);

  return sendSuccess(res, {
    message: 'Audit logs retrieved',
    data: logs,
    meta: buildPaginationMeta({ total, page, limit }),
  });
});
