const User = require('../models/User');
const Allocation = require('../models/Allocation');
const Complaint = require('../models/Complaint');
const { ApiError, asyncHandler } = require('../utils/ApiError');

// GET /api/users?role=student&search=ravi   (admin)
exports.listUsers = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.query.role) filter.role = req.query.role;
  if (req.query.search) {
    const rx = new RegExp(String(req.query.search).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [{ name: rx }, { email: rx }, { rollNo: rx }];
  }
  const users = await User.find(filter).sort({ createdAt: -1 });
  res.json({ success: true, count: users.length, users });
});

// POST /api/users   (admin) - create warden or admin accounts
exports.createUser = asyncHandler(async (req, res) => {
  const { name, email, password, role, rollNo, phone } = req.body;
  if (!name || !email || !password) throw new ApiError(400, 'name, email and password are required');
  if (role && !['student', 'warden', 'admin'].includes(role)) throw new ApiError(400, 'Invalid role');
  const user = await User.create({ name, email, password, role: role || 'warden', rollNo, phone });
  res.status(201).json({ success: true, user });
});

// DELETE /api/users/:id   (admin)
exports.deleteUser = asyncHandler(async (req, res) => {
  if (String(req.user._id) === req.params.id) throw new ApiError(400, 'You cannot delete your own account');
  const user = await User.findById(req.params.id);
  if (!user) throw new ApiError(404, 'User not found');
  const active = await Allocation.exists({ student: user._id, status: 'allotted' });
  if (active) throw new ApiError(409, 'Student currently holds a room. Vacate the room first.');
  // remove the user's history too so no orphan records stay behind
  await Promise.all([Allocation.deleteMany({ student: user._id }), Complaint.deleteMany({ student: user._id })]);
  await user.deleteOne();
  res.json({ success: true, message: 'User deleted' });
});
