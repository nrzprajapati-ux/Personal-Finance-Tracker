import { isLocalRequest } from '../utils/requestOrigin.js';
import { env } from '../config/env.js';
import { ApiError } from '../utils/ApiError.js';

export function notFound(req, _res, next) {
  next(ApiError.notFound(`Route not found: ${req.method} ${req.originalUrl}`));
}

// Express 5 forwards rejected promises from async handlers here automatically.
// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, _next) {
  let status = err.statusCode || err.status || 500;
  let message = err.message || 'Internal server error';
  let details = err.details;

  if (err.type === 'entity.parse.failed') {
    status = 400; message = 'Malformed JSON body';
  } else if (err.code === 'ER_DUP_ENTRY') {
    status = 409; message = 'A record with these details already exists';
  } else if (err.code === 'ER_NO_REFERENCED_ROW_2' || err.code === 'ER_ROW_IS_REFERENCED_2') {
    status = 409; message = 'This record is linked to other data';
  } else if (['ECONNREFUSED', 'ECONNRESET', 'PROTOCOL_CONNECTION_LOST', 'ER_ACCESS_DENIED_ERROR', 'ER_BAD_DB_ERROR'].includes(err.code)) {
    status = 503; message = 'Database unavailable. Please try again in a moment.';
    // Known condition (e.g. MySQL restarting): one line is enough, no stack trace.
    if (!env.isTest) console.warn(`[${new Date().toISOString()}] ${req.method} ${req.originalUrl} -> database unavailable (${err.code})`);
    return res.status(status).json({ success: false, error: { message } });
  }

  const isOperational = err instanceof ApiError || status < 500;
  if (!isOperational || status >= 500) {
    if (!env.isTest) console.error(`[${new Date().toISOString()}] ${req.method} ${req.originalUrl}`, err);
    if (env.isProduction && status === 500) { message = 'Internal server error'; details = undefined; }
  }

  res.status(status).json({
    success: false,
    error: { message, ...(details ? { details } : {}) },
    ...(env.isProduction || status < 500 || !isLocalRequest(req) ? {} : { stack: err.stack }),
  });
}
