import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import rateLimit from 'express-rate-limit';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { env } from './config/env.js';
import { ROLES } from './config/constants.js';
import { authenticate } from './middleware/auth.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { uploadsDir } from './middleware/upload.js';
import { MaintenanceComplaint } from './models/MaintenanceComplaint.js';
import { MaintenanceTask } from './models/MaintenanceTask.js';
import authRoutes from './routes/authRoutes.js';
import organizationRoutes from './routes/organizationRoutes.js';
import userRoutes from './routes/userRoutes.js';
import notificationRoutes from './routes/notificationRoutes.js';
import auditLogRoutes from './routes/auditLogRoutes.js';
import systemRoutes from './routes/systemRoutes.js';
import dashboardRoutes from './routes/dashboardRoutes.js';
import buildingRoutes from './routes/buildingRoutes.js';
import householdRoutes from './routes/householdRoutes.js';
import meterRoutes from './routes/meterRoutes.js';
import readingRoutes from './routes/readingRoutes.js';
import tankRoutes from './routes/tankRoutes.js';
import distributionRoutes from './routes/distributionRoutes.js';
import tankerRoutes from './routes/tankerRoutes.js';
import shortageRoutes from './routes/shortageRoutes.js';
import consumptionRoutes from './routes/consumptionRoutes.js';
import alertRoutes from './routes/alertRoutes.js';
import analyticsRoutes from './routes/analyticsRoutes.js';
import reportRoutes from './routes/reportRoutes.js';
import complaintRoutes from './routes/complaintRoutes.js';
import maintenanceRoutes from './routes/maintenanceRoutes.js';
import tariffRoutes from './routes/tariffRoutes.js';
import billRoutes from './routes/billRoutes.js';
import paymentRoutes from './routes/paymentRoutes.js';
import simulationRoutes from './routes/simulationRoutes.js';
import mapRoutes from './routes/mapRoutes.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const stripNoSqlOperators = (value) => {
  if (Array.isArray(value)) {
    return value.map(stripNoSqlOperators);
  }
  if (value && typeof value === 'object' && !(value instanceof Date) && !Buffer.isBuffer(value)) {
    const clean = {};
    for (const [k, v] of Object.entries(value)) {
      if (k.startsWith('$') || k.includes('\0')) continue;
      clean[k] = stripNoSqlOperators(v);
    }
    return clean;
  }
  return value;
};

export const createApp = () => {
  const app = express();

  const trustProxyVal = Number.isNaN(Number(env.TRUST_PROXY))
    ? env.TRUST_PROXY
    : Number(env.TRUST_PROXY);
  app.set('trust proxy', trustProxyVal);

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    })
  );

  app.use(
    cors({
      origin: env.CLIENT_URL,
      credentials: true,
    })
  );

  const limiter = rateLimit({
    windowMs: env.RATE_LIMIT_WINDOW_MS,
    max: env.RATE_LIMIT_MAX,
    standardHeaders: true,
    legacyHeaders: false,
    message: { success: false, message: 'Too many requests, please try again later.' },
  });
  app.use('/api', limiter);

  app.use(express.json({ limit: '2mb' }));
  app.use(express.urlencoded({ extended: true, limit: '2mb' }));
  app.use(cookieParser());

  // Strip NoSQL query-operator injection ($ne, $in, $where, etc.) from query & body
  app.use((req, _res, next) => {
    if (req.query && typeof req.query === 'object') {
      req.query = stripNoSqlOperators(req.query);
    }
    if (req.body && typeof req.body === 'object') {
      req.body = stripNoSqlOperators(req.body);
    }
    next();
  });

  // Organization-isolated upload retrieval (no cross-tenant access)
  app.get('/uploads/:filename', authenticate, async (req, res, next) => {
    try {
      const safeName = path.basename(req.params.filename || '');
      if (!safeName || safeName !== req.params.filename || safeName.startsWith('.')) {
        return res.status(404).json({ success: false, message: 'File not found' });
      }
      if (!req.orgId) {
        return res.status(403).json({ success: false, message: 'Cross-organization file access is prohibited' });
      }

      const relPath = `/uploads/${safeName}`;
      const complaintQuery = { organizationId: req.orgId, photos: relPath };
      if (req.user.role === ROLES.RESIDENT) {
        complaintQuery.reporterUserId = req.user._id;
      }

      const [complaintMatch, taskMatch] = await Promise.all([
        MaintenanceComplaint.exists(complaintQuery),
        req.user.role === ROLES.RESIDENT
          ? Promise.resolve(null)
          : MaintenanceTask.exists({ organizationId: req.orgId, completionPhotos: relPath }),
      ]);

      if (!complaintMatch && !taskMatch) {
        return res.status(403).json({ success: false, message: 'You do not have access to this file' });
      }

      const fullPath = path.resolve(uploadsDir || path.join(__dirname, 'uploads'), safeName);
      if (!fs.existsSync(fullPath)) {
        return res.status(404).json({ success: false, message: 'File not found' });
      }

      res.setHeader('X-Content-Type-Options', 'nosniff');
      return res.sendFile(fullPath);
    } catch (err) {
      return next(err);
    }
  });

  app.get('/api/health', (_req, res) => {
    res.json({
      success: true,
      message: 'AquaGrid API is running',
      data: {
        environment: env.NODE_ENV,
        timestamp: new Date().toISOString(),
      },
    });
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/organizations', organizationRoutes);
  app.use('/api/users', userRoutes);
  app.use('/api/notifications', notificationRoutes);
  app.use('/api/audit-logs', auditLogRoutes);
  app.use('/api/system', systemRoutes);
  app.use('/api/dashboard', dashboardRoutes);
  app.use('/api/buildings', buildingRoutes);
  app.use('/api/households', householdRoutes);
  app.use('/api/meters', meterRoutes);
  app.use('/api/readings', readingRoutes);
  app.use('/api/tanks', tankRoutes);
  app.use('/api/distributions', distributionRoutes);
  app.use('/api/tankers', tankerRoutes);
  app.use('/api/shortages', shortageRoutes);
  app.use('/api/consumption', consumptionRoutes);
  app.use('/api/alerts', alertRoutes);
  app.use('/api/analytics', analyticsRoutes);
  app.use('/api/reports', reportRoutes);
  app.use('/api/complaints', complaintRoutes);
  app.use('/api/maintenance', maintenanceRoutes);
  app.use('/api/tariffs', tariffRoutes);
  app.use('/api/bills', billRoutes);
  app.use('/api/payments', paymentRoutes);
  app.use('/api/simulation', simulationRoutes);
  app.use('/api/maps', mapRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
};
