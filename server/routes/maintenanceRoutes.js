import { Router } from 'express';
import { ROLES } from '../config/constants.js';
import { listMaintenanceTasks, updateMaintenanceTask } from '../controllers/maintenanceController.js';
import { authenticate, authorizeRoles, enforceOrgIsolation, requireOrgContext } from '../middleware/auth.js';
import { imageUpload, validateImageMagicBytes } from '../middleware/upload.js';

const router = Router();

router.use(authenticate, enforceOrgIsolation, requireOrgContext);

router.get(
  '/tasks',
  authorizeRoles(ROLES.ORG_ADMIN, ROLES.WATER_MANAGER, ROLES.MAINTENANCE_STAFF),
  listMaintenanceTasks
);
router.put(
  '/tasks/:id',
  authorizeRoles(ROLES.ORG_ADMIN, ROLES.MAINTENANCE_STAFF),
  imageUpload.array('photos', 4),
  validateImageMagicBytes,
  updateMaintenanceTask
);

export default router;
