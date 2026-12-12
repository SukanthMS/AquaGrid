import { Router } from 'express';
import { ROLES } from '../config/constants.js';
import { getOrganizationAnalytics } from '../controllers/analyticsController.js';
import { authenticate, authorizeRoles, enforceOrgIsolation, requireOrgContext } from '../middleware/auth.js';

const router = Router();

router.use(authenticate, enforceOrgIsolation, requireOrgContext);
router.get(
  '/overview',
  authorizeRoles(ROLES.ORG_ADMIN, ROLES.WATER_MANAGER),
  getOrganizationAnalytics
);

export default router;
