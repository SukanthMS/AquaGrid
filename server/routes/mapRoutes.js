import { Router } from 'express';
import { getMapLocations } from '../controllers/mapController.js';
import { authenticate, enforceOrgIsolation, requireOrgContext } from '../middleware/auth.js';

const router = Router();

router.use(authenticate, enforceOrgIsolation, requireOrgContext);
router.get('/locations', getMapLocations);

export default router;
