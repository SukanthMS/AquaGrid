import { Router } from 'express';
import { ROLES } from '../config/constants.js';
import {
  createTank,
  getTankHistory,
  listTanks,
  recordTankAdjustment,
  updateTank,
} from '../controllers/tankController.js';
import { authenticate, authorizeRoles, enforceOrgIsolation, requireOrgContext } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { tankAdjustmentSchema, waterTankSchema } from '../validators/operationsValidators.js';

const router = Router();

router.use(authenticate, enforceOrgIsolation, requireOrgContext);

router.get('/', listTanks);
router.get('/:id/history', getTankHistory);
router.post('/', authorizeRoles(ROLES.ORG_ADMIN), validate(waterTankSchema), createTank);
router.put('/:id', authorizeRoles(ROLES.ORG_ADMIN, ROLES.WATER_MANAGER), validate(waterTankSchema.partial()), updateTank);
router.post(
  '/:id/adjust',
  authorizeRoles(ROLES.ORG_ADMIN, ROLES.WATER_MANAGER),
  validate(tankAdjustmentSchema),
  recordTankAdjustment
);

export default router;
