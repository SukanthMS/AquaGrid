import { Router } from 'express';
import { getRoleDashboard } from '../controllers/dashboardController.js';
import { authenticate, enforceOrgIsolation } from '../middleware/auth.js';

const router = Router();

router.use(authenticate, enforceOrgIsolation);
router.get('/', getRoleDashboard);

export default router;
