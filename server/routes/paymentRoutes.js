import { Router } from 'express';
import { ROLES } from '../config/constants.js';
import { listPayments, recordPayment } from '../controllers/paymentController.js';
import { authenticate, authorizeRoles, enforceOrgIsolation, requireOrgContext } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { paymentCreateSchema } from '../validators/supportValidators.js';

const router = Router();

router.use(authenticate, enforceOrgIsolation, requireOrgContext);

router.get('/', authorizeRoles(ROLES.ORG_ADMIN, ROLES.RESIDENT), listPayments);
router.post('/', authorizeRoles(ROLES.ORG_ADMIN), validate(paymentCreateSchema), recordPayment);

export default router;
