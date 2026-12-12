import { cleanupUploadedFiles } from './upload.js';

export const validate = (schema, source = 'body') => (req, _res, next) => {
  try {
    const parsed = schema.parse(req[source]);
    req[source] = parsed;
    next();
  } catch (err) {
    cleanupUploadedFiles(req.files || (req.file ? [req.file] : []));
    next(err);
  }
};
