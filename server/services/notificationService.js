import { Notification } from '../models/Notification.js';
import { User } from '../models/User.js';

let ioInstance = null;

export const setSocketIO = (io) => {
  ioInstance = io;
};

export const getSocketIO = () => ioInstance;

export const createNotification = async ({
  organizationId = null,
  recipientUserId,
  type,
  title,
  message,
  entityType = null,
  entityId = null,
  severity = 'INFO',
  isDemoData = false,
}) => {
  const doc = await Notification.create({
    organizationId,
    recipientUserId,
    type,
    title,
    message,
    entityType,
    entityId: entityId ? entityId.toString() : null,
    severity,
    isDemoData,
  });

  if (ioInstance) {
    ioInstance.to(`user:${recipientUserId.toString()}`).emit('notification:new', doc);
  }
  return doc;
};

export const notifyOrganizationRoles = async ({
  organizationId,
  roles,
  type,
  title,
  message,
  entityType = null,
  entityId = null,
  severity = 'INFO',
}) => {
  if (!organizationId) return [];
  const recipients = await User.find({
    organizationId,
    role: { $in: roles },
    status: 'ACTIVE',
  }).select('_id');

  const results = await Promise.all(
    recipients.map((u) =>
      createNotification({
        organizationId,
        recipientUserId: u._id,
        type,
        title,
        message,
        entityType,
        entityId,
        severity,
      })
    )
  );
  return results;
};

export const emitOrgEvent = (organizationId, event, payload) => {
  if (ioInstance && organizationId) {
    ioInstance.to(`org:${organizationId.toString()}`).emit(event, payload);
  }
};
