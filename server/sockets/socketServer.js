import { Server } from 'socket.io';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { ROLES } from '../config/constants.js';
import { Organization } from '../models/Organization.js';
import { User } from '../models/User.js';
import { setSocketIO } from '../services/notificationService.js';

let ioInstance = null;

const parseCookies = (cookieHeader = '') => {
  const result = {};
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx > 0) {
      const key = part.slice(0, idx).trim();
      const rawVal = part.slice(idx + 1).trim();
      try {
        result[key] = decodeURIComponent(rawVal);
      } catch {
        result[key] = rawVal;
      }
    }
  }
  return result;
};

export const initSocketServer = (httpServer) => {
  const io = new Server(httpServer, {
    cors: {
      origin: env.CLIENT_URL,
      credentials: true,
    },
    maxHttpBufferSize: 1e6,
  });

  io.use(async (socket, next) => {
    try {
      let token = socket.handshake.auth?.token;
      if (!token && socket.handshake.headers?.cookie) {
        const parsed = parseCookies(socket.handshake.headers.cookie);
        token = parsed.aquagrid_access_token;
      }
      if (!token || typeof token !== 'string') {
        return next(new Error('Authentication required'));
      }
      const decoded = jwt.verify(token, env.JWT_ACCESS_SECRET, {
        algorithms: ['HS256'],
        issuer: 'aquagrid-api',
        audience: 'aquagrid-client',
      });
      const user = await User.findById(decoded.sub).select('_id role organizationId status name');
      if (!user || user.status !== 'ACTIVE') {
        return next(new Error('Unauthorized socket user'));
      }
      if (user.role !== ROLES.SUPER_ADMIN) {
        if (!user.organizationId) {
          return next(new Error('Organization assignment missing'));
        }
        const org = await Organization.findById(user.organizationId).select('status');
        if (!org || org.status !== 'ACTIVE') {
          return next(new Error('Organization is suspended or inactive'));
        }
      }
      socket.user = user;
      return next();
    } catch {
      return next(new Error('Invalid or expired socket authentication token'));
    }
  });

  io.on('connection', (socket) => {
    const userId = socket.user._id.toString();
    socket.join(`user:${userId}`);
    if (socket.user.organizationId) {
      socket.join(`org:${socket.user.organizationId.toString()}`);
    }
    socket.emit('socket:connected', {
      userId,
      role: socket.user.role,
      organizationId: socket.user.organizationId,
    });
  });

  ioInstance = io;
  setSocketIO(io);
  return io;
};

export const disconnectUserSockets = (userId) => {
  if (!ioInstance || !userId) return;
  ioInstance.in(`user:${userId.toString()}`).disconnectSockets(true);
};

export const disconnectOrgSockets = (orgId) => {
  if (!ioInstance || !orgId) return;
  ioInstance.in(`org:${orgId.toString()}`).disconnectSockets(true);
};
