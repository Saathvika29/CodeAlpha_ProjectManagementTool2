const crypto = require('crypto');
const User = require('../models/User');
const { isValidEmail, sanitizeString, AppError } = require('../utils/validators');

/**
 * PUT /api/users/profile
 */
async function updateProfile(req, res) {
  const user = await User.findById(req.user._id);
  if (!user) throw new AppError('User not found', 404);

  if (req.body.name !== undefined) {
    const name = sanitizeString(req.body.name, 80);
    if (name.length < 2) throw new AppError('Name must be at least 2 characters', 400);
    user.name = name;
  }

  if (req.body.jobTitle !== undefined) {
    user.jobTitle = sanitizeString(req.body.jobTitle, 80);
  }

  if (req.body.avatarColor !== undefined) {
    const color = sanitizeString(req.body.avatarColor, 20);
    if (/^#[0-9A-Fa-f]{6}$/.test(color)) {
      user.avatarColor = color;
    }
  }

  if (req.body.themePreference !== undefined) {
    if (!['light', 'dark', 'system'].includes(req.body.themePreference)) {
      throw new AppError('Invalid theme preference', 400);
    }
    user.themePreference = req.body.themePreference;
  }

  if (req.body.notificationPreferences && typeof req.body.notificationPreferences === 'object') {
    const allowedKeys = [
      'taskAssigned',
      'projectInvite',
      'newComment',
      'statusChanged',
      'deadlineApproaching',
      'taskCompleted',
    ];
    for (const key of allowedKeys) {
      if (typeof req.body.notificationPreferences[key] === 'boolean') {
        user.notificationPreferences[key] = req.body.notificationPreferences[key];
      }
    }
  }

  await user.save();

  res.json({
    success: true,
    message: 'Profile updated',
    user: user.toSafeJSON(),
  });
}

/**
 * POST /api/users/request-email-change
 * Generates a verification token for the new email address.
 * In local dev without SMTP configured, returns the verificationToken so it can be verified.
 */
async function requestEmailChange(req, res) {
  const newEmail = sanitizeString(req.body.newEmail, 160).toLowerCase();
  const password = req.body.password;

  if (!isValidEmail(newEmail)) {
    throw new AppError('Please provide a valid new email address', 400);
  }
  if (!password) {
    throw new AppError('Password is required to change email', 400);
  }

  const user = await User.findById(req.user._id).select('+password +pendingEmail +emailVerificationToken +emailVerificationExpires');
  if (!(await user.matchPassword(password))) {
    throw new AppError('Incorrect password', 401);
  }

  if (newEmail === user.email) {
    throw new AppError('New email matches your current email', 400);
  }

  const existing = await User.findOne({ email: newEmail });
  if (existing) {
    throw new AppError('That email is already registered to another account', 409);
  }

  const rawToken = crypto.randomBytes(16).toString('hex');
  user.pendingEmail = newEmail;
  user.emailVerificationToken = crypto.createHash('sha256').update(rawToken).digest('hex');
  user.emailVerificationExpires = new Date(Date.now() + 60 * 60 * 1000); // 1 hour
  await user.save();

  res.json({
    success: true,
    message: `Verification token generated for ${newEmail}. Enter the token to confirm your email change.`,
    pendingEmail: newEmail,
    // Documented local-development fallback when no SMTP server is configured
    devVerificationToken: process.env.NODE_ENV !== 'production' ? rawToken : undefined,
  });
}

/**
 * POST /api/users/verify-email-change
 */
async function verifyEmailChange(req, res) {
  const token = sanitizeString(req.body.token, 128);
  if (!token) {
    throw new AppError('Verification token is required', 400);
  }

  const hashedToken = crypto.createHash('sha256').update(token).digest('hex');
  const user = await User.findById(req.user._id).select('+pendingEmail +emailVerificationToken +emailVerificationExpires');

  if (
    !user.pendingEmail ||
    !user.emailVerificationToken ||
    user.emailVerificationToken !== hashedToken ||
    !user.emailVerificationExpires ||
    user.emailVerificationExpires < new Date()
  ) {
    throw new AppError('Invalid or expired email verification token', 400);
  }

  const existing = await User.findOne({ email: user.pendingEmail });
  if (existing && String(existing._id) !== String(user._id)) {
    throw new AppError('Email is already in use', 409);
  }

  user.email = user.pendingEmail;
  user.pendingEmail = null;
  user.emailVerificationToken = null;
  user.emailVerificationExpires = null;
  await user.save();

  res.json({
    success: true,
    message: 'Email updated and verified successfully',
    user: user.toSafeJSON(),
  });
}

/**
 * POST /api/users/avatar
 */
async function uploadUserAvatar(req, res) {
  if (!req.file) {
    throw new AppError('Please upload an image file', 400);
  }

  const user = await User.findById(req.user._id);
  user.avatar = `/uploads/${req.file.filename}`;
  await user.save();

  res.json({
    success: true,
    message: 'Avatar updated',
    user: user.toSafeJSON(),
  });
}

module.exports = {
  updateProfile,
  requestEmailChange,
  verifyEmailChange,
  uploadUserAvatar,
};
