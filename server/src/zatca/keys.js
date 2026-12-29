import crypto from 'node:crypto';

// The company's signing key pair (ECDSA).
// KEY_CURVE: ZATCA's Developer Portal manual (section 5.3.2) generates the keys with OpenSSL and calls the curve
// "P-256 (secp256k1)", while the Security Features Implementation Standards say only "P-256". The SDK's own sample
// commands decide this: it must be checked against them (see README "ZATCA Phase 2") before any real use.
export const KEY_CURVE = 'secp256k1';

export function generateSigningKeyPair() {
  const { privateKey, publicKey } = crypto.generateKeyPairSync('ec', { namedCurve: KEY_CURVE });
  return {
    privateKeyPem: privateKey.export({ type: 'pkcs8', format: 'pem' }),
    publicKeyPem: publicKey.export({ type: 'spki', format: 'pem' }),
  };
}
