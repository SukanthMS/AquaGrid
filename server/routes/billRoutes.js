import { Router } from 'express';
import { ROLES } from '../config/constants.js';
import {
  generateBills,
  getBillById,
  listBills,
  markOverdueBills,
} from '../controllers/billController.js';
import { authenticate, authorizeRoles, enforceOrgIsolation, requireOrgContext } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { billGenerateSchema } from '../validators/supportValidators.js';

const router = Router();

router.use(authenticate, enforceOrgIsolation, requireOrgContext);

router.get('/', authorizeRoles(ROLES.ORG_ADMIN, ROLES.RESIDENT), listBills);
router.get('/:id', authorizeRoles(ROLES.ORG_ADMIN, ROLES.RESIDENT), getBillById);
router.post('/generate', authorizeRoles(ROLES.ORG_ADMIN), validate(billGenerateSchema), generateBills);
router.post('/mark-overdue', authorizeRoles(ROLES.ORG_ADMIN), markOverdueBills);

export default router;
