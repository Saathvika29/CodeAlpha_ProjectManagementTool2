const User = require('../models/User');
const Workspace = require('../models/Workspace');
const Invitation = require('../models/Invitation');
const generateToken = require('../utils/generateToken');
const { isValidEmail, sanitizeString, AppError } = require('../utils/validators');
const { logActivity } = require('../utils/activityAndNotify');

const AVATAR_COLORS = ['#4F46E5', '#0D9488', '#D97706', '#DC2626', '#7C3AED', '#2563EB'];

async function makeUniqueSlug(baseName) {
  const base =
    baseName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 32) || 'workspace';
  let slug = base;
  let counter = 1;
  while (await Workspace.exists({ slug })) {
    slug = `${base}-${counter++}`;
  }
  return slug;
}

async function getUserWorkspaces(userId) {
  return Workspace.find({ 'members.user': userId })
    .select('name slug description owner members settings createdAt')
    .sort({ createdAt: 1 });
}

/**
 * POST /api/auth/register
 */
async function register(req, res) {
  const name = sanitizeString(req.body.name, 80);
  const email = sanitizeString(req.body.email, 160).toLowerCase();
  const password = req.body.password;
  const jobTitle = sanitizeString(req.body.jobTitle, 80) || 'Product Builder';

  if (!name || name.length < 2) {
    throw new AppError('Name must be at least 2 characters', 400);
  }
  if (!isValidEmail(email)) {
    throw new AppError('Please provide a valid email address', 400);
  }
  if (typeof password !== 'string' || password.length < 6) {
    throw new AppError('Password must be at least 6 characters', 400);
  }

  const existing = await User.findOne({ email });
  if (existing) {
    throw new AppError('An account with this email already exists', 409);
  }

  const avatarColor = AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)];
  const user = await User.create({
    name,
    email,
    password,
    jobTitle,
    avatarColor,
  });

  // Create default personal/team workspace
  const firstName = name.split(' ')[0];
  const wsName = `${firstName}'s Workspace`;
  const slug = await makeUniqueSlug(wsName);
  const workspace = await Workspace.create({
    name: wsName,
    slug,
    description: 'Default workspace for projects and tasks',
    owner: user._id,
    members: [{ user: user._id, role: 'Admin' }],
  });

  user.activeWorkspace = workspace._id;
  await user.save();

  await logActivity({
    workspaceId: workspace._id,
    actorId: user._id,
    action: 'workspace_created',
    description: `${user.name} created workspace "${workspace.name}"`,
  });

  const pendingInvitations = await Invitation.find({
    email,
    status: 'pending',
    expiresAt: { $gt: new Date() },
  }).populate('workspace', 'name slug');

  const token = generateToken(user._id);
  const workspaces = await getUserWorkspaces(user._id);

  res.status(201).json({
    success: true,
    token,
    user: user.toSafeJSON(),
    workspaces,
    pendingInvitations,
  });
}

/**
 * POST /api/auth/login
 */
async function login(req, res) {
  const email = sanitizeString(req.body.email, 160).toLowerCase();
  const password = req.body.password;

  if (!isValidEmail(email) || typeof password !== 'string' || !password) {
    throw new AppError('Please provide email and password', 400);
  }

  const user = await User.findOne({ email }).select('+password');
  if (!user || !(await user.matchPassword(password))) {
    throw new AppError('Invalid email or password', 401);
  }

  user.lastSeenAt = new Date();
  let workspaces = await getUserWorkspaces(user._id);

  // Ensure user always has an activeWorkspace if they belong to at least one
  if (
    workspaces.length > 0 &&
    (!user.activeWorkspace ||
      !workspaces.some((w) => String(w._id) === String(user.activeWorkspace)))
  ) {
    user.activeWorkspace = workspaces[0]._id;
  }
  await user.save();

  const pendingInvitations = await Invitation.find({
    email: user.email,
    status: 'pending',
    expiresAt: { $gt: new Date() },
  }).populate('workspace', 'name slug');

  const token = generateToken(user._id);

  res.json({
    success: true,
    token,
    user: user.toSafeJSON(),
    workspaces,
    pendingInvitations,
  });
}

/**
 * GET /api/auth/me
 */
async function getMe(req, res) {
  const workspaces = await getUserWorkspaces(req.user._id);
  if (
    workspaces.length > 0 &&
    (!req.user.activeWorkspace ||
      !workspaces.some((w) => String(w._id) === String(req.user.activeWorkspace)))
  ) {
    req.user.activeWorkspace = workspaces[0]._id;
    await req.user.save();
  }

  const pendingInvitations = await Invitation.find({
    email: req.user.email,
    status: 'pending',
    expiresAt: { $gt: new Date() },
  }).populate('workspace', 'name slug');

  res.json({
    success: true,
    user: req.user.toSafeJSON(),
    workspaces,
    pendingInvitations,
  });
}

/**
 * POST /api/auth/logout
 */
async function logout(req, res) {
  await User.findByIdAndUpdate(req.user._id, { lastSeenAt: new Date() });
  res.json({ success: true, message: 'Logged out successfully' });
}

/**
 * PUT /api/auth/change-password
 */
async function changePassword(req, res) {
  const { currentPassword, newPassword } = req.body;
  if (!currentPassword || typeof newPassword !== 'string' || newPassword.length < 6) {
    throw new AppError(
      'Current password and a new password of at least 6 characters are required',
      400
    );
  }

  const user = await User.findById(req.user._id).select('+password');
  if (!(await user.matchPassword(currentPassword))) {
    throw new AppError('Current password is incorrect', 401);
  }

  user.password = newPassword;
  await user.save();

  res.json({
    success: true,
    message: 'Password updated successfully',
  });
}

module.exports = {
  register,
  login,
  getMe,
  logout,
  changePassword,
};
