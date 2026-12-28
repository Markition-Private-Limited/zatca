import { User } from '../models/User.js';
import { Invite } from '../models/Invite.js';
import { ALL_ROLES, ROLES } from '../constants/roles.js';
import { isValidEmail, isNonEmptyString, normalizeMobile, passwordProblem, appUrl } from '../utils/validators.js';
import { generateOpaqueToken, hashToken, signAuthToken } from '../utils/tokens.js';
import { sendInviteEmail } from '../utils/email.js';

const INVITE_EXPIRY_DAYS = 7;

export async function listTeam(req, res) {
  const users = await User.find({ companyId: req.user.companyId, status: { $ne: 'removed' } }).select(
    'email mobile role status createdAt'
  );
  const invites = await Invite.find({ companyId: req.user.companyId, status: 'pending' }).select(
    'email role createdAt expiresAt'
  );
  return res.json({ users, pendingInvites: invites });
}

export async function inviteTeammate(req, res) {
  const { email, role } = req.body || {};

  if (!isValidEmail(email) || !ALL_ROLES.includes(role)) {
    return res.status(400).json({ error: 'A valid email and role are required.' });
  }
  if (role === ROLES.OWNER) {
    return res.status(400).json({ error: 'There can only be one owner per company.' });
  }

  const existingUser = await User.findOne({ email: email.toLowerCase() });
  if (existingUser) {
    return res.status(409).json({ error: 'A user with this email already has an account.' });
  }

  const { raw, hash } = generateOpaqueToken();
  await Invite.deleteMany({ companyId: req.user.companyId, email: email.toLowerCase(), status: 'pending' });

  const invite = await Invite.create({
    companyId: req.user.companyId,
    email: email.toLowerCase(),
    role,
    invitedBy: req.user._id,
    tokenHash: hash,
    expiresAt: new Date(Date.now() + INVITE_EXPIRY_DAYS * 24 * 60 * 60 * 1000),
  });

  const acceptUrl = `${appUrl()}/accept-invite?token=${raw}&email=${encodeURIComponent(email)}`;
  await sendInviteEmail(email, acceptUrl, role).catch(() => {});

  return res.status(201).json({ invite: { id: invite._id, email: invite.email, role: invite.role } });
}

export async function acceptInvite(req, res) {
  const { email, token, password, mobile } = req.body || {};

  if (!isValidEmail(email) || !isNonEmptyString(token) || !isNonEmptyString(password)) {
    return res.status(400).json({ error: 'Email, token and password are required.' });
  }
  const fields = {};
  const phone = normalizeMobile(mobile);
  if (!phone) fields.mobile = isNonEmptyString(mobile) ? 'Enter a valid mobile number.' : 'Enter your mobile number.';
  const problem = passwordProblem(password);
  if (problem) fields.password = problem;
  if (Object.keys(fields).length) return res.status(400).json({ error: 'Please correct the highlighted fields.', fields });

  const tokenHash = hashToken(token);
  const invite = await Invite.findOne({
    email: email.toLowerCase(),
    tokenHash,
    status: 'pending',
    expiresAt: { $gt: new Date() },
  });

  if (!invite) {
    return res.status(400).json({ error: 'This invite link is invalid or has expired.' });
  }

  const existingUser = await User.findOne({ email: email.toLowerCase() });
  if (existingUser) {
    invite.status = 'revoked';
    await invite.save();
    return res.status(409).json({ error: 'An account with this email already exists.' });
  }

  const passwordHash = await User.hashPassword(password);
  const user = await User.create({
    email: email.toLowerCase(),
    mobile: phone,
    passwordHash,
    companyId: invite.companyId,
    role: invite.role,
    status: 'active',
  });

  invite.status = 'accepted';
  await invite.save();

  const authToken = signAuthToken(user);
  res.cookie('token', authToken, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });

  return res.status(201).json({ user: { id: user._id, email: user.email, role: user.role } });
}

export async function removeTeammate(req, res) {
  const { userId } = req.params;

  const target = await User.findOne({ _id: userId, companyId: req.user.companyId });
  if (!target) return res.status(404).json({ error: 'User not found.' });

  if (target.role === ROLES.OWNER) {
    return res.status(400).json({ error: 'The owner cannot be removed.' });
  }
  if (target._id.equals(req.user._id)) {
    return res.status(400).json({ error: 'You cannot remove yourself.' });
  }

  // Marking the user 'removed' (rather than deleting) means requireAuth rejects their
  // existing session token on their very next request, cutting off access immediately.
  target.status = 'removed';
  await target.save();

  return res.status(204).end();
}
