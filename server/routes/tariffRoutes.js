import { Router } from 'express';
import { ROLES } from '../config/constants.js';
import { createTariff, listTariffs, updateTariff } from '../controllers/tariffController.js';
import { authenticate, authorizeRoles, enforceOrgIsolation, requireOrgContext } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { tariffSchema } from '../validators/supportValidators.js';

const router = Router();

router.use(authenticate, enforceOrgIsolation, requireOrgContext);

router.get('/', authorizeRoles(ROLES.ORG_ADMIN, ROLES.WATER_MANAGER), listTariffs);
router.post('/', authorizeRoles(ROLES.ORG_ADMIN), validate(tariffSchema), createTariff);
router.put('/:id', authorizeRoles(ROLES.ORG_ADMIN), validate(tariffSchema.partial()), updateTariff);

export default router;
