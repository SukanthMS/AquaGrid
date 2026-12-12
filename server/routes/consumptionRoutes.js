import { Router } from 'express';
import { getConsumptionAnalytics } from '../controllers/consumptionController.js';
import { authenticate, enforceOrgIsolation, requireOrgContext } from '../middleware/auth.js';

const router = Router();

router.use(authenticate, enforceOrgIsolation, requireOrgContext);
router.get('/', getConsumptionAnalytics);

export default router;
