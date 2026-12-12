import { Router } from 'express';
import { ROLES } from '../config/constants.js';
import {
  addComplaintComment,
  createComplaint,
  listComplaints,
  updateComplaint,
} from '../controllers/complaintController.js';
import { authenticate, authorizeRoles, enforceOrgIsolation, requireOrgContext } from '../middleware/auth.js';
import { imageUpload, validateImageMagicBytes } from '../middleware/upload.js';
import { validate } from '../middleware/validate.js';
import { complaintCreateSchema, complaintUpdateSchema } from '../validators/supportValidators.js';

const router = Router();

router.use(authenticate, enforceOrgIsolation, requireOrgContext);

router.get('/', listComplaints);
router.post(
  '/',
  imageUpload.array('photos', 4),
  validateImageMagicBytes,
  validate(complaintCreateSchema),
  createComplaint
);
router.put(
  '/:id',
  authorizeRoles(ROLES.ORG_ADMIN, ROLES.WATER_MANAGER, ROLES.MAINTENANCE_STAFF),
  validate(complaintUpdateSchema),
  updateComplaint
);
router.post('/:id/comments', addComplaintComment);

export default router;
