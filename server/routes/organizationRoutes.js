import { Router } from 'express';
import { ROLES } from '../config/constants.js';
import {
  createOrganization,
  getMyOrganization,
  getOrganizationById,
  listOrganizations,
  updateMyOrganization,
  updateOrganization,
} from '../controllers/organizationController.js';
import { authenticate, authorizeRoles } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { createOrganizationSchema, updateOrganizationSchema } from '../validators/orgUserValidators.js';

const router = Router();

router.use(authenticate);

router.get('/mine', authorizeRoles(ROLES.ORG_ADMIN, ROLES.WATER_MANAGER, ROLES.MAINTENANCE_STAFF, ROLES.RESIDENT), getMyOrganization);
router.put('/mine', authorizeRoles(ROLES.ORG_ADMIN), validate(updateOrganizationSchema), updateMyOrganization);

router.get('/', authorizeRoles(ROLES.SUPER_ADMIN), listOrganizations);
router.post('/', authorizeRoles(ROLES.SUPER_ADMIN), validate(createOrganizationSchema), createOrganization);
router.get('/:id', authorizeRoles(ROLES.SUPER_ADMIN), getOrganizationById);
router.put('/:id', authorizeRoles(ROLES.SUPER_ADMIN), validate(updateOrganizationSchema), updateOrganization);

export default router;
