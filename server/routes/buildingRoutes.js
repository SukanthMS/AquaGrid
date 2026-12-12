import { Router } from 'express';
import { ROLES } from '../config/constants.js';
import { createBuilding, listBuildings, updateBuilding } from '../controllers/buildingController.js';
import { authenticate, authorizeRoles, enforceOrgIsolation, requireOrgContext } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { buildingSchema } from '../validators/coreManagementValidators.js';

const router = Router();

router.use(authenticate, enforceOrgIsolation, requireOrgContext);

router.get('/', listBuildings);
router.post('/', authorizeRoles(ROLES.ORG_ADMIN), validate(buildingSchema), createBuilding);
router.put('/:id', authorizeRoles(ROLES.ORG_ADMIN), validate(buildingSchema.partial()), updateBuilding);

export default router;
