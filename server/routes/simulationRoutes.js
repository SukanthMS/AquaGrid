import { Router } from 'express';
import { ROLES } from '../config/constants.js';
import {
  deleteSimulationData,
  getSimulationStatus,
  triggerSimulationTick,
  updateSimulationConfig,
} from '../controllers/simulationController.js';
import { authenticate, authorizeRoles, enforceOrgIsolation, requireOrgContext } from '../middleware/auth.js';

const router = Router();

router.use(authenticate, enforceOrgIsolation, requireOrgContext);

router.get('/', authorizeRoles(ROLES.ORG_ADMIN, ROLES.WATER_MANAGER), getSimulationStatus);
router.put('/', authorizeRoles(ROLES.ORG_ADMIN), updateSimulationConfig);
router.post('/tick', authorizeRoles(ROLES.ORG_ADMIN), triggerSimulationTick);
router.delete('/records', authorizeRoles(ROLES.ORG_ADMIN), deleteSimulationData);

export default router;
