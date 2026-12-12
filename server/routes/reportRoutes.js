import { Router } from 'express';
import { ROLES } from '../config/constants.js';
import { exportReport, previewReport } from '../controllers/reportController.js';
import { authenticate, authorizeRoles, enforceOrgIsolation, requireOrgContext } from '../middleware/auth.js';

const router = Router();

router.use(authenticate, enforceOrgIsolation, requireOrgContext);

router.get(
  '/preview',
  authorizeRoles(ROLES.ORG_ADMIN, ROLES.WATER_MANAGER),
  previewReport
);
router.get(
  '/export',
  authorizeRoles(ROLES.ORG_ADMIN, ROLES.WATER_MANAGER),
  exportReport
);

export default router;
