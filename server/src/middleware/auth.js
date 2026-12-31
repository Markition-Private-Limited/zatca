import { verifyAuthToken } from '../utils/tokens.js';
import { User } from '../models/User.js';

// Loads the user fresh from the DB on every request (not just from the JWT claims)
// so a removed teammate loses access immediately rather than waiting for token expiry.
export async function requireAuth(req, res, next) {
  try {
    const token = req.cookies?.token || (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
    if (!token) return res.status(401).json({ error: 'Not authenticated' });

    const payload = verifyAuthToken(token);
    const user = await User.findById(payload.sub);

    if (!user || user.status !== 'active') {
      return res.status(401).json({ error: 'Not authenticated' });
    }

    req.user = user;
    next();
  } catch (err) {
    return res.status(401).json({ error: 'Not authenticated' });
  }
}

// test