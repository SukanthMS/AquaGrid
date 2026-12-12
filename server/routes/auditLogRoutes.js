import { Router } from 'express';
import { ROLES } from '../config/constants.js';
import { listAuditLogs } from '../controllers/auditLogController.js';
import { authenticate, authorizeRoles, enforceOrgIsolation } from '../middleware/auth.js';

const router = Router();

router.use(authenticate, enforceOrgIsolation);
router.get('/', authorizeRoles(ROLES.SUPER_ADMIN, ROLES.ORG_ADMIN), listAuditLogs);

export default router;
