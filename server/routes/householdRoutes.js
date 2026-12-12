import { Router } from 'express';
import { ROLES } from '../config/constants.js';
import {
  assignResident,
  createAssignmentRequest,
  createHousehold,
  getHouseholdAssignmentHistory,
  listAssignmentRequests,
  listHouseholds,
  listUnassignedResidents,
  removeResident,
  reviewAssignmentRequest,
  updateHousehold,
} from '../controllers/householdController.js';
import { authenticate, authorizeRoles, enforceOrgIsolation, requireOrgContext } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import {
  assignmentRequestSchema,
  assignResidentSchema,
  householdSchema,
  removeResidentSchema,
  reviewAssignmentRequestSchema,
} from '../validators/coreManagementValidators.js';

const router = Router();

router.use(authenticate, enforceOrgIsolation, requireOrgContext);

router.get('/', listHouseholds);
router.get(
  '/unassigned-residents',
  authorizeRoles(ROLES.ORG_ADMIN),
  listUnassignedResidents
);
router.get(
  '/assignment-requests',
  authorizeRoles(ROLES.ORG_ADMIN, ROLES.RESIDENT),
  listAssignmentRequests
);
router.post(
  '/assignment-requests',
  authorizeRoles(ROLES.RESIDENT),
  validate(assignmentRequestSchema),
  createAssignmentRequest
);
router.put(
  '/assignment-requests/:requestId/review',
  authorizeRoles(ROLES.ORG_ADMIN),
  validate(reviewAssignmentRequestSchema),
  reviewAssignmentRequest
);

router.post('/', authorizeRoles(ROLES.ORG_ADMIN), validate(householdSchema), createHousehold);
router.put('/:id', authorizeRoles(ROLES.ORG_ADMIN), validate(householdSchema.partial()), updateHousehold);
router.post(
  '/:id/assign-resident',
  authorizeRoles(ROLES.ORG_ADMIN),
  validate(assignResidentSchema),
  assignResident
);
router.post(
  '/:id/remove-resident',
  authorizeRoles(ROLES.ORG_ADMIN),
  validate(removeResidentSchema),
  removeResident
);
router.get(
  '/:id/assignment-history',
  authorizeRoles(ROLES.ORG_ADMIN),
  getHouseholdAssignmentHistory
);

export default router;
