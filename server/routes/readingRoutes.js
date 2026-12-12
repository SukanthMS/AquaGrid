import { Router } from 'express';
import multer from 'multer';
import { ROLES } from '../config/constants.js';
import { importReadingsCsv, listReadings, submitReading } from '../controllers/readingController.js';
import { authenticate, authorizeRoles, enforceOrgIsolation, requireOrgContext } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { ApiError } from '../utils/ApiError.js';
import { meterReadingSchema } from '../validators/coreManagementValidators.js';

const allowedCsvMimes = new Set([
  'text/csv',
  'application/csv',
  'application/vnd.ms-excel',
  'text/plain',
]);

const csvUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const isCsvExt = file.originalname?.toLowerCase().endsWith('.csv');
    const isCsvMime = allowedCsvMimes.has(file.mimetype);
    if (isCsvExt && isCsvMime) {
      cb(null, true);
    } else {
      cb(new ApiError(400, 'Only valid CSV files (.csv) are allowed'));
    }
  },
});

const router = Router();

router.use(authenticate, enforceOrgIsolation, requireOrgContext);

router.get('/', listReadings);
router.post(
  '/',
  authorizeRoles(ROLES.ORG_ADMIN, ROLES.WATER_MANAGER),
  validate(meterReadingSchema),
  submitReading
);
router.post(
  '/import-csv',
  authorizeRoles(ROLES.ORG_ADMIN, ROLES.WATER_MANAGER),
  csvUpload.single('file'),
  importReadingsCsv
);

export default router;
