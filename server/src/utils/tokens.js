import crypto from 'crypto';
import jwt from 'jsonwebtoken';

export function signAuthToken(user) {
  return jwt.sign(
    { sub: user._id.toString(), companyId: user.companyId.toString(), role: user.role },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
  );
}

export function verifyAuthToken(token) {
  return jwt.verify(token, process.env.JWT_SECRET);
}

// Returns { raw, hash } — store only the hash, email/link only the raw value.
export function generateOpaqueToken() {
  const raw = crypto.randomBytes(32).toString('hex');
  const hash = crypto.createHash('sha256').update(raw).digest('hex');
  return { raw, hash };
}

export function hashToken(raw) {
  return crypto.createHash('sha256').update(raw).digest('hex');
}
