import { User } from '../models/User.js';
import { Company } from '../models/Company.js';
import { ROLES } from '../constants/roles.js';
import { isValidEmail, isNonEmptyString, normalizeMobile, passwordProblem, appUrl } from '../utils/validators.js';
import { signAuthToken, generateOpaqueToken, hashToken } from '../utils/tokens.js';
import { sendAccountLockedEmail, sendPasswordResetEmail } from '../utils/email.js';

const MAX_LOGIN_ATTEMPTS = Number(process.env.MAX_LOGIN_ATTEMPTS) || 5;
const LOCKOUT_MINUTES = Number(process.env.LOCKOUT_MINUTES) || 15;
const TRIAL_PERIOD_DAYS = Number(process.env.TRIAL_PERIOD_DAYS) || 10;
const RESET_TOKEN_MINUTES = 30;

export const COOKIE_OPTIONS = {
  httpOnly: true,
  sameSite: 'lax',
  secure: process.env.NODE_ENV === 'production',
  maxAge: 7 * 24 * 60 * 60 * 1000,
};

export function userPublicShape(user, company) {
  return {
    id: user._id,
    email: user.email,
    mobile: user.mobile,
    role: user.role,
    companyId: user.companyId,
    company: company
      ? {
          id: company._id,
          legalNameEn: company.legalNameEn,
          legalNameAr: company.legalNameAr,
          vatNumber: company.vatNumber,
          crNumber: company.crNumber,
          address: company.address,
          trialEndsAt: company.trialEndsAt,
          isTrialActive: company.isTrialActive(),
          isProfileComplete: company.isProfileComplete(),
          isTestCompany: Boolean(company.isTestCompany),
          zatca: { phase: company.zatcaPhase || 1, setupStarted: Boolean(company.zatcaSetupStarted) },
        }
      : null,
  };
}

export async function signup(req, res) {
  const body = req.body || {};
  const email = typeof body.email === 'string' ? body.email.trim() : '';
  const mobile = normalizeMobile(body.mobile);
  const password = body.password;

  const fields = {};
  if (!email) fields.email = 'Enter your email address.';
  else if (!isValidEmail(email) || email.length > 254) fields.email = 'Enter a valid email address.';
  if (!isNonEmptyString(body.mobile)) fields.mobile = 'Enter your mobile number.';
  else if (!mobile) fields.mobile = 'Enter a valid mobile number.';
  const problem = passwordProblem(password);
  if (problem) fields.password = problem;
  if (Object.keys(fields).length) return res.status(400).json({ error: 'Please correct the highlighted fields.', fields });

  const existing = await User.findOne({ email: email.toLowerCase() });
  if (existing) {
    return res.status(409).json({
      error: 'An account with this email already exists.',
      action: 'sign_in',
    });
  }

  const passwordHash = await User.hashPassword(password);
  const trialEndsAt = new Date(Date.now() + TRIAL_PERIOD_DAYS * 24 * 60 * 60 * 1000);

  // Create the company first, then the owner user, linking them together.
  const company = new Company({ ownerId: null, trialEndsAt });
  const user = new User({
    email: email.toLowerCase(),
    mobile,
    passwordHash,
    companyId: company._id,
    role: ROLES.OWNER,
    status: 'active',
  });
  company.ownerId = user._id;

  await company.save();
  await user.save();

  const token = signAuthToken(user);
  res.cookie('token', token, COOKIE_OPTIONS);
  return res.status(201).json({ user: userPublicShape(user, company) });
}

export async function login(req, res) {
  const { email, password } = req.body || {};
  if (!isValidEmail(email) || !isNonEmptyString(password)) {
    return res.status(400).json({ error: 'Email and password are required.' });
  }

  const user = await User.findOne({ email: email.toLowerCase() });
  // Same generic message whether the email exists or not, to avoid user enumeration.
  const genericError = { error: 'Invalid email or password.' };

  if (!user || user.status !== 'active') {
    return res.status(401).json(genericError);
  }

  if (user.isLocked()) {
    return res.status(423).json({
      error: 'This account is temporarily locked due to repeated failed login attempts. Try again later or reset your password.',
    });
  }

  const valid = await user.comparePassword(password);
  if (!valid) {
    user.failedLoginAttempts += 1;

    if (user.failedLoginAttempts >= MAX_LOGIN_ATTEMPTS) {
      user.lockUntil = new Date(Date.now() + LOCKOUT_MINUTES * 60 * 1000);
      user.failedLoginAttempts = 0;
      await user.save();

      const owner = await User.findOne({ companyId: user.companyId, role: ROLES.OWNER });
      if (owner) {
        await sendAccountLockedEmail(owner.email, user.email).catch(() => {});
      }

      return res.status(423).json({
        error: 'Too many failed attempts. This account has been temporarily locked and the owner has been notified.',
      });
    }

    await user.save();
    return res.status(401).json(genericError);
  }

  user.failedLoginAttempts = 0;
  user.lockUntil = null;
  await user.save();

  const company = await Company.findById(user.companyId);
  const token = signAuthToken(user);
  res.cookie('token', token, COOKIE_OPTIONS);
  return res.json({ user: userPublicShape(user, company) });
}

export async function logout(_req, res) {
  res.clearCookie('token', COOKIE_OPTIONS);
  return res.status(204).end();
}

export async function me(req, res) {
  const company = await Company.findById(req.user.companyId);
  return res.json({ user: userPublicShape(req.user, company) });
}

export async function forgotPassword(req, res) {
  const { email } = req.body || {};
  if (!isValidEmail(email)) {
    return res.status(400).json({ error: 'A valid email is required.' });
  }

  const user = await User.findOne({ email: email.toLowerCase(), status: 'active' });

  // Always respond the same way, whether or not the account exists, to avoid leaking which emails are registered.
  if (user) {
    const { raw, hash } = generateOpaqueToken();
    user.resetPasswordTokenHash = hash;
    user.resetPasswordExpires = new Date(Date.now() + RESET_TOKEN_MINUTES * 60 * 1000);
    await user.save();

    const resetUrl = `${appUrl()}/reset-password?token=${raw}&email=${encodeURIComponent(user.email)}`;
    await sendPasswordResetEmail(user.email, resetUrl).catch(() => {});
  }

  return res.json({ message: 'If that email is registered, a password reset link has been sent.' });
}

export async function resetPassword(req, res) {
  const { email, token, password } = req.body || {};
  if (!isValidEmail(email) || !isNonEmptyString(token) || !isNonEmptyString(password)) {
    return res.status(400).json({ error: 'Email, token and new password are required.' });
  }
  const problem = passwordProblem(password);
  if (problem) return res.status(400).json({ error: problem, fields: { password: problem } });

  const tokenHash = hashToken(token);
  const user = await User.findOne({
    email: email.toLowerCase(),
    resetPasswordTokenHash: tokenHash,
    resetPasswordExpires: { $gt: new Date() },
  });

  if (!user) {
    return res.status(400).json({ error: 'This reset link is invalid or has expired.' });
  }

  user.passwordHash = await User.hashPassword(password);
  user.resetPasswordTokenHash = null;
  user.resetPasswordExpires = null;
  user.failedLoginAttempts = 0;
  user.lockUntil = null;
  await user.save();

  return res.json({ message: 'Password has been reset. You can now sign in.' });
}
