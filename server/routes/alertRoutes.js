import { Router } from 'express';
import { ROLES } from '../config/constants.js';
import { listAlerts, runAnomalyScan, updateAlertStatus } from '../controllers/alertController.js';
import { authenticate, authorizeRoles, enforceOrgIsolation, requireOrgContext } from '../middleware/auth.js';

const router = Router();

router.use(authenticate, enforceOrgIsolation, requireOrgContext);

router.get(
  '/',
  authorizeRoles(ROLES.ORG_ADMIN, ROLES.WATER_MANAGER, ROLES.MAINTENANCE_STAFF),
  listAlerts
);
router.post(
  '/run-scan',
  authorizeRoles(ROLES.ORG_ADMIN, ROLES.WATER_MANAGER),
  runAnomalyScan
);
router.put(
  '/:id',
  authorizeRoles(ROLES.ORG_ADMIN, ROLES.WATER_MANAGER, ROLES.MAINTENANCE_STAFF),
  updateAlertStatus
);

export default router;
