import { AuditLog } from '../models/AuditLog.js';

export const recordAudit = async ({
  req = null,
  user = null,
  organizationId = null,
  action,
  entityType,
  entityId = null,
  summary,
  metadata = {},
  isDemoData = false,
}) => {
  try {
    const actor = user || req?.user || null;
    const orgId = organizationId || actor?.organizationId || null;
    const ipAddress = req?.ip || req?.headers?.['x-forwarded-for'] || '';

    await AuditLog.create({
      userId: actor?._id || null,
      userName: actor?.name || 'System',
      role: actor?.role || 'SYSTEM',
      organizationId: orgId,
      action,
      entityType,
      entityId: entityId ? entityId.toString() : null,
      summary,
      metadata,
      ipAddress: typeof ipAddress === 'string' ? ipAddress : '',
      isDemoData,
    });
  } catch (err) {
    // Audit logging must not crash business transactions, but log error for observability
    console.error('[AuditLog Error]', err.message);
  }
};
