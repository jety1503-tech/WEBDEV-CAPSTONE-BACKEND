const Complaint = require('../models/Complaint');
const Allocation = require('../models/Allocation');
const { ApiError, asyncHandler } = require('../utils/ApiError');

const populate = [
  { path: 'student', select: 'name email rollNo' },
  { path: 'room', select: 'hostel block roomNumber' },
  { path: 'assignedTo', select: 'name' },
];

// POST /api/complaints     (student) - must currently hold a room
exports.createComplaint = asyncHandler(async (req, res) => {
  const allotment = await Allocation.findOne({ student: req.user._id, status: 'allotted' });
  if (!allotment) throw new ApiError(400, 'You need an allotted room before raising a complaint');

  const { title, description, category, priority } = req.body;
  const complaint = await Complaint.create({
    student: req.user._id,
    room: allotment.room,
    title,
    description,
    category,
    priority,
  });
  await complaint.populate(populate);
  res.status(201).json({ success: true, complaint });
});

// GET /api/complaints?status=&priority=&category=&page=&limit=
// students see only their own, wardens/admins see everything
exports.listComplaints = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.user.role === 'student') filter.student = req.user._id;
  ['status', 'priority', 'category'].forEach((k) => {
    if (req.query[k]) filter[k] = req.query[k];
  });

  const page = Math.max(parseInt(req.query.page) || 1, 1);
  const limit = Math.min(Math.max(parseInt(req.query.limit) || 50, 1), 200);

  const [complaints, total] = await Promise.all([
    Complaint.find(filter)
      .populate(populate)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit),
    Complaint.countDocuments(filter),
  ]);
  res.json({ success: true, total, page, pages: Math.ceil(total / limit), count: complaints.length, complaints });
});

// GET /api/complaints/:id
exports.getComplaint = asyncHandler(async (req, res) => {
  const complaint = await Complaint.findById(req.params.id).populate(populate);
  if (!complaint) throw new ApiError(404, 'Complaint not found');
  if (req.user.role === 'student' && String(complaint.student._id) !== String(req.user._id)) {
    throw new ApiError(403, 'Not your complaint');
  }
  res.json({ success: true, complaint });
});

// PUT /api/complaints/:id/status     body: { status, resolutionNote }     (warden, admin)
exports.updateStatus = asyncHandler(async (req, res) => {
  const { status, resolutionNote, priority } = req.body;
  if (status && !['open', 'in-progress', 'resolved', 'closed'].includes(status)) {
    throw new ApiError(400, 'status must be open, in-progress, resolved or closed');
  }
  const complaint = await Complaint.findById(req.params.id);
  if (!complaint) throw new ApiError(404, 'Complaint not found');

  if (status) {
    complaint.status = status;
    if (status === 'in-progress') complaint.assignedTo = req.user._id;
    if (status === 'resolved' || status === 'closed') {
      complaint.resolvedAt = complaint.resolvedAt || new Date();
    } else {
      complaint.resolvedAt = undefined;
    }
  }
  if (priority) complaint.priority = priority;
  if (resolutionNote !== undefined) complaint.resolutionNote = resolutionNote;
  await complaint.save();
  await complaint.populate(populate);
  res.json({ success: true, complaint });
});

// DELETE /api/complaints/:id     (student: own + still open, admin: any)
exports.deleteComplaint = asyncHandler(async (req, res) => {
  const complaint = await Complaint.findById(req.params.id);
  if (!complaint) throw new ApiError(404, 'Complaint not found');
  if (req.user.role === 'student') {
    if (String(complaint.student) !== String(req.user._id)) throw new ApiError(403, 'Not your complaint');
    if (complaint.status !== 'open') throw new ApiError(400, 'Only open complaints can be withdrawn');
  } else if (req.user.role !== 'admin') {
    throw new ApiError(403, 'Only admin can delete complaints');
  }
  await complaint.deleteOne();
  res.json({ success: true, message: 'Complaint deleted' });
});
