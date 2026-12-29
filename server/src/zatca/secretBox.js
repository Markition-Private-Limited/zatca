import crypto from 'node:crypto';

// Encrypts what must never be stored readable: the company's private key and the secrets ZATCA issues.
// AES-256-GCM; the key comes from ZATCA_KEY_SECRET (server/.env), which is separate from JWT_SECRET.
// Stored form: "v1.<iv>.<tag>.<ciphertext>", each part Base64.
const SALT = 'zatca-secret-box-v1';
let cached = { secret: null, key: null };

function keyFor(secret) {
  if (cached.secret !== secret) cached = { secret, key: crypto.scryptSync(secret, SALT, 32) };
  return cached.key;
}

function secret() {
  const s = process.env.ZATCA_KEY_SECRET;
  if (s && s.length >= 16) return s;
  // Local development and tests only. A real server must set ZATCA_KEY_SECRET.
  if (process.env.NODE_ENV !== 'production') return 'development-only-zatca-key-secret-not-for-real-use';
  throw new Error('ZATCA_KEY_SECRET is not set (at least 16 characters). Set it in server/.env.');
}

export function encryptSecret(plain) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', keyFor(secret()), iv);
  const ct = Buffer.concat([cipher.update(String(plain), 'utf8'), cipher.final()]);
  return ['v1', iv.toString('base64'), cipher.getAuthTag().toString('base64'), ct.toString('base64')].join('.');
}

export function decryptSecret(stored) {
  const [v, iv, tag, ct] = String(stored).split('.');
  if (v !== 'v1' || !iv || !tag || !ct) throw new Error('Stored secret is not readable.');
  const decipher = crypto.createDecipheriv('aes-256-gcm', keyFor(secret()), Buffer.from(iv, 'base64'));
  decipher.setAuthTag(Buffer.from(tag, 'base64'));
  return Buffer.concat([decipher.update(Buffer.from(ct, 'base64')), decipher.final()]).toString('utf8');
}
