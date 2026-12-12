import { Router } from 'express';
import { ROLES } from '../config/constants.js';
import {
  createShortageIncident,
  getShortageOverview,
  resolveShortageIncident,
} from '../controllers/shortageController.js';
import { authenticate, authorizeRoles, enforceOrgIsolation, requireOrgContext } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { shortageCreateSchema } from '../validators/operationsValidators.js';

const router = Router();

router.use(authenticate, enforceOrgIsolation, requireOrgContext);

router.get('/', getShortageOverview);
router.post(
  '/',
  authorizeRoles(ROLES.ORG_ADMIN, ROLES.WATER_MANAGER),
  validate(shortageCreateSchema),
  createShortageIncident
);
router.put(
  '/:id',
  authorizeRoles(ROLES.ORG_ADMIN, ROLES.WATER_MANAGER),
  resolveShortageIncident
);

export default router;
