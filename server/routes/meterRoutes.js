import { Router } from 'express';
import { ROLES } from '../config/constants.js';
import {
  createMeter,
  getMeterDetails,
  listMeters,
  replaceMeter,
  updateMeter,
} from '../controllers/meterController.js';
import { authenticate, authorizeRoles, enforceOrgIsolation, requireOrgContext } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { meterReplacementSchema, waterMeterSchema } from '../validators/coreManagementValidators.js';

const router = Router();

router.use(authenticate, enforceOrgIsolation, requireOrgContext);

router.get('/', listMeters);
router.get('/:id', getMeterDetails);
router.post('/', authorizeRoles(ROLES.ORG_ADMIN), validate(waterMeterSchema), createMeter);
router.put('/:id', authorizeRoles(ROLES.ORG_ADMIN), validate(waterMeterSchema.partial()), updateMeter);
router.post('/:id/replace', authorizeRoles(ROLES.ORG_ADMIN), validate(meterReplacementSchema), replaceMeter);

export default router;
