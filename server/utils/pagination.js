import mongoose from 'mongoose';

const DEFAULT_ALLOWED_SORT = new Set(['createdAt', 'updatedAt']);

export const ensureString = (value) => (typeof value === 'string' ? value.trim() : '');

export const escapeRegex = (value) => {
  const str = ensureString(value);
  if (!str) return '';
  return str.slice(0, 100).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
};

export const isValidObjectId = (id) =>
  typeof id === 'string' &&
  /^[a-fA-F0-9]{24}$/.test(id) &&
  mongoose.Types.ObjectId.isValid(id);

export const parsePagination = (query = {}, allowedSortFields = []) => {
  const page = Math.max(1, parseInt(ensureString(String(query.page ?? '1')) || '1', 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(ensureString(String(query.limit ?? '20')) || '20', 10) || 20));
  const skip = (page - 1) * limit;

  const allowed = new Set([...DEFAULT_ALLOWED_SORT, ...allowedSortFields]);
  const rawSortBy = ensureString(query.sortBy);
  const sortBy = allowed.has(rawSortBy) ? rawSortBy : 'createdAt';
  const sortOrder = ensureString(query.sortOrder) === 'asc' ? 1 : -1;

  return { page, limit, skip, sort: { [sortBy]: sortOrder } };
};

export const buildPaginationMeta = ({ total, page, limit }) => ({
  total,
  page,
  limit,
  totalPages: Math.max(1, Math.ceil(total / limit)),
});
