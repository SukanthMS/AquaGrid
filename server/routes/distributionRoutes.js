import { Router } from 'express';
import { ROLES } from '../config/constants.js';
import {
  createDistribution,
  listDistributions,
  updateDistributionStatus,
} from '../controllers/distributionController.js';
import { authenticate, authorizeRoles, enforceOrgIsolation, requireOrgContext } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import {
  distributionCreateSchema,
  distributionStatusSchema,
} from '../validators/operationsValidators.js';

const router = Router();

router.use(authenticate, enforceOrgIsolation, requireOrgContext);

router.get('/', authorizeRoles(ROLES.ORG_ADMIN, ROLES.WATER_MANAGER), listDistributions);
router.post(
  '/',
  authorizeRoles(ROLES.ORG_ADMIN, ROLES.WATER_MANAGER),
  validate(distributionCreateSchema),
  createDistribution
);
router.put(
  '/:id/status',
  authorizeRoles(ROLES.ORG_ADMIN, ROLES.WATER_MANAGER),
  validate(distributionStatusSchema),
  updateDistributionStatus
);

export default router;
