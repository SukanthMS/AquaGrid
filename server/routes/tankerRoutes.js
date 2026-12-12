import { Router } from 'express';
import { ROLES } from '../config/constants.js';
import {
  createTankerRequest,
  listTankerRequests,
  updateTankerRequest,
} from '../controllers/tankerController.js';
import { authenticate, authorizeRoles, enforceOrgIsolation, requireOrgContext } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { tankerCreateSchema, tankerUpdateSchema } from '../validators/operationsValidators.js';

const router = Router();

router.use(authenticate, enforceOrgIsolation, requireOrgContext);

router.get('/', listTankerRequests);
router.post('/', validate(tankerCreateSchema), createTankerRequest);
router.put(
  '/:id',
  authorizeRoles(ROLES.ORG_ADMIN, ROLES.WATER_MANAGER),
  validate(tankerUpdateSchema),
  updateTankerRequest
);

export default router;
