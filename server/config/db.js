import mongoose from 'mongoose';
import { env } from './env.js';

let replicaSetSupported = null;

export const connectDB = async (uri = env.MONGODB_URI) => {
  mongoose.set('strictQuery', true);
  const conn = await mongoose.connect(uri);
  await checkTransactionSupport();
  return conn;
};

export const checkTransactionSupport = async () => {
  try {
    const admin = mongoose.connection.db.admin();
    const hello = await admin.command({ hello: 1 });
    replicaSetSupported = Boolean(hello.setName || hello.msg === 'isdbgrid');
  } catch {
    replicaSetSupported = false;
  }
  return replicaSetSupported;
};

export const isTransactionSupported = () => Boolean(replicaSetSupported);

/**
 * Runs an operation inside a Mongoose transaction when MongoDB runs as a replica set/mongos,
 * and falls back gracefully on standalone local MongoDB instances while keeping atomic updates.
 */
export const runInTransaction = async (work) => {
  if (!isTransactionSupported()) {
    return work(null);
  }
  const session = await mongoose.startSession();
  try {
    let result;
    await session.withTransaction(async () => {
      result = await work(session);
    });
    return result;
  } finally {
    await session.endSession();
  }
};
