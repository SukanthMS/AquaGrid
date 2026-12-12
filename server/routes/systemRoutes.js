import { Router } from 'express';
import { ROLES } from '../config/constants.js';
import {
  getPlatformOverview,
  getSystemSettings,
  upsertSystemSetting,
} from '../controllers/systemController.js';
import { authenticate, authorizeRoles } from '../middleware/auth.js';

const router = Router();

router.use(authenticate, authorizeRoles(ROLES.SUPER_ADMIN));

router.get('/overview', getPlatformOverview);
router.get('/settings', getSystemSettings);
router.put('/settings', upsertSystemSetting);

export default router;
