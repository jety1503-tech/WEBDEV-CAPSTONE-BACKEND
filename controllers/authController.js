const User = require('../models/User');
const { ApiError, asyncHandler } = require('../utils/ApiError');
const { signToken } = require('../utils/token');

// POST /api/auth/register  (public - always creates a STUDENT)
exports.register = asyncHandler(async (req, res) => {
  const { name, email, password, rollNo, phone } = req.body;
  if (!name || !email || !password) throw new ApiError(400, 'name, email and password are required');

  const exists = await User.findOne({ email: String(email).toLowerCase() });
  if (exists) throw new ApiError(409, 'Email already registered');

  const user = await User.create({ name, email, password, rollNo, phone, role: 'student' });
  res.status(201).json({ success: true, token: signToken(user), user });
});

// POST /api/auth/login
exports.login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) throw new ApiError(400, 'email and password are required');

  const user = await User.findOne({ email: String(email).toLowerCase() }).select('+password');
  if (!user || !(await user.matchPassword(password))) throw new ApiError(401, 'Invalid email or password');

  res.json({ success: true, token: signToken(user), user });
});

// GET /api/auth/me
exports.me = asyncHandler(async (req, res) => {
  res.json({ success: true, user: req.user });
});
