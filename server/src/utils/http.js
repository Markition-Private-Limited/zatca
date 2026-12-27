// Small helpers shared by the customer and item controllers.

// Anything a client sends is untrusted: a field that should be text but arrives as an object
// (for example {"$ne": ""}) must never reach a database query, so it is turned into '' here.
export const str = (value) => (typeof value === 'string' ? value.trim() : '');

export const isObjectId = (value) => typeof value === 'string' && /^[a-f\d]{24}$/i.test(value);

export const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// 400 with a message for the page and, per field, a message to show beside that field
export function validationFailed(res, fields) {
  return res.status(400).json({ error: 'Please correct the highlighted fields.', fields });
}

// Express 4 does not catch errors thrown inside async handlers; this passes them on to the app's error handler.
export const wrap = (handler) => (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);

// Throw this inside a handler to answer with a particular status and body.
export class HttpError extends Error {
  constructor(status, body) {
    super(typeof body === 'string' ? body : body?.error || 'Error');
    this.status = status;
    this.body = typeof body === 'string' ? { error: body } : body;
  }
}
