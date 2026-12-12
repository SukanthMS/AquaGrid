import { Organization } from '../models/Organization.js';
import { User } from '../models/User.js';
import { AuditLog } from '../models/AuditLog.js';
import { SystemSetting } from '../models/SystemSetting.js';
import { sendSuccess } from '../utils/ApiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { recordAudit } from '../services/auditService.js';

export const getPlatformOverview = asyncHandler(async (_req, res) => {
  const [
    totalOrgs,
    activeOrgs,
    suspendedOrgs,
    totalUsers,
    activeUsers,
    orgsByType,
    recentActivity,
  ] = await Promise.all([
    Organization.countDocuments(),
    Organization.countDocuments({ status: 'ACTIVE' }),
    Organization.countDocuments({ status: 'SUSPENDED' }),
    User.countDocuments(),
    User.countDocuments({ status: 'ACTIVE' }),
    Organization.aggregate([{ $group: { _id: '$type', count: { $sum: 1 } } }]),
    AuditLog.find().sort({ createdAt: -1 }).limit(12).populate('organizationId', 'name code'),
  ]);

  return sendSuccess(res, {
    message: 'Platform overview fetched',
    data: {
      stats: {
        totalOrganizations: totalOrgs,
        activeOrganizations: activeOrgs,
        suspendedOrganizations: suspendedOrgs,
        totalUsers,
        activeUsers,
      },
      orgsByType,
      recentActivity,
    },
  });
});

export const getSystemSettings = asyncHandler(async (_req, res) => {
  const settings = await SystemSetting.find().sort({ key: 1 });
  return sendSuccess(res, {
    message: 'System settings fetched',
    data: settings,
  });
});

export const upsertSystemSetting = asyncHandler(async (req, res) => {
  const { key, value, description = '' } = req.body;
  if (!key) {
    return res.status(400).json({ success: false, message: 'Setting key is required' });
  }
  const setting = await SystemSetting.findOneAndUpdate(
    { key },
    { value, description, updatedBy: req.user._id },
    { new: true, upsert: true, runValidators: true }
  );
  await recordAudit({
    req,
    action: 'SYSTEM_SETTING_UPDATE',
    entityType: 'SystemSetting',
    entityId: setting._id,
    summary: `Updated system setting "${key}"`,
  });
  return sendSuccess(res, {
    message: 'System setting saved',
    data: setting,
  });
});
