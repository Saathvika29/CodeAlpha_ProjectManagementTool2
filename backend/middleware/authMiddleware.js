const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { AppError } = require('../utils/validators');

/**
 * Protect routes by verifying JWT Bearer token and attaching req.user.
 */
async function protect(req, res, next) {
  let token = null;

  if (req.headers.authorization && req.headers.authorization.startsWith('Bearer ')) {
    token = req.headers.authorization.split(' ')[1];
  }

  if (!token) {
    return next(new AppError('Not authorized, authentication token is missing', 401));
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(decoded.id);
    if (!user) {
      return next(new AppError('Not authorized, user no longer exists', 401));
    }
    req.user = user;
    next();
  } catch (err) {
    return next(new AppError('Not authorized, invalid or expired token', 401));
  }
}

module.exports = { protect };
