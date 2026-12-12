import { Router } from 'express';
import { ROLES } from '../config/constants.js';
import { createUser, listUsers, updateUser } from '../controllers/userController.js';
import { authenticate, authorizeRoles, enforceOrgIsolation } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { createUserSchema, updateUserSchema } from '../validators/orgUserValidators.js';

const router = Router();

router.use(authenticate, enforceOrgIsolation);

router.get(
  '/',
  authorizeRoles(ROLES.SUPER_ADMIN, ROLES.ORG_ADMIN, ROLES.WATER_MANAGER),
  listUsers
);
router.post(
  '/',
  authorizeRoles(ROLES.SUPER_ADMIN, ROLES.ORG_ADMIN),
  validate(createUserSchema),
  createUser
);
router.put(
  '/:id',
  authorizeRoles(ROLES.SUPER_ADMIN, ROLES.ORG_ADMIN),
  validate(updateUserSchema),
  updateUser
);

export default router;
