const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { ApiError, asyncHandler } = require('../utils/ApiError');

// Verifies the Bearer token and attaches the user to req.user
const protect = asyncHandler(async (req, res, next) => {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) {
    throw new ApiError(401, 'Not authorized: token missing');
  }
  let decoded;
  try {
    decoded = jwt.verify(header.split(' ')[1], process.env.JWT_SECRET);
  } catch (e) {
    throw new ApiError(401, 'Not authorized: token invalid or expired');
  }
  const user = await User.findById(decoded.id);
  if (!user) throw new ApiError(401, 'Not authorized: user no longer exists');
  req.user = user;
  next();
});

// Restricts a route to the given roles, e.g. authorize('warden', 'admin')
const authorize =
  (...roles) =>
  (req, res, next) => {
    if (!roles.includes(req.user.role)) {
      return next(new ApiError(403, `Role '${req.user.role}' is not allowed to access this resource`));
    }
    next();
  };

module.exports = { protect, authorize };
