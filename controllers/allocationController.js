const Allocation = require('../models/Allocation');
const Room = require('../models/Room');
const { ApiError, asyncHandler } = require('../utils/ApiError');

const populate = [
  { path: 'student', select: 'name email rollNo phone' },
  { path: 'room', select: 'hostel block roomNumber floor capacity occupied' },
  { path: 'allottedBy', select: 'name' },
];

// POST /api/allocations/request     (student)
exports.requestRoom = asyncHandler(async (req, res) => {
  const active = await Allocation.findOne({ student: req.user._id, status: { $in: ['requested', 'allotted'] } });
  if (active) {
    throw new ApiError(
      409,
      active.status === 'allotted'
        ? 'You already have a room. Vacate it before requesting another.'
        : 'You already have a pending room request.'
    );
  }
  const { preferredHostel, note } = req.body;
  const allocation = await Allocation.create({ student: req.user._id, preferredHostel, note });
  res.status(201).json({ success: true, allocation });
});

// GET /api/allocations/my     (student) - history, newest first
exports.myAllocations = asyncHandler(async (req, res) => {
  const allocations = await Allocation.find({ student: req.user._id }).populate(populate).sort({ createdAt: -1 });
  res.json({ success: true, count: allocations.length, allocations });
});

// GET /api/allocations?status=requested     (warden, admin)
exports.listAllocations = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.query.status) filter.status = req.query.status;
  const allocations = await Allocation.find(filter).populate(populate).sort({ createdAt: -1 });
  res.json({ success: true, count: allocations.length, allocations });
});

// PUT /api/allocations/:id/allot     body: { roomId }     (warden, admin)
exports.allot = asyncHandler(async (req, res) => {
  const { roomId } = req.body;
  if (!roomId) throw new ApiError(400, 'roomId is required');

  const allocation = await Allocation.findById(req.params.id);
  if (!allocation) throw new ApiError(404, 'Allocation request not found');
  if (allocation.status !== 'requested') throw new ApiError(400, `Request is already ${allocation.status}`);

  const alreadyHasRoom = await Allocation.exists({ student: allocation.student, status: 'allotted' });
  if (alreadyHasRoom) throw new ApiError(409, 'Student already holds a room');

  // CAPACITY CHECK: atomic - the increment only happens if a bed is still free,
  // so two wardens allotting at the same time can never overfill a room.
  const room = await Room.findOneAndUpdate(
    { _id: roomId, $expr: { $lt: ['$occupied', '$capacity'] } },
    { $inc: { occupied: 1 } },
    { new: true }
  );
  if (!room) {
    const exists = await Room.exists({ _id: roomId });
    throw exists ? new ApiError(409, 'Room is full') : new ApiError(404, 'Room not found');
  }

  try {
    allocation.room = room._id;
    allocation.status = 'allotted';
    allocation.allottedBy = req.user._id;
    allocation.allottedAt = new Date();
    allocation.remarks = req.body.remarks;
    await allocation.save();
  } catch (err) {
    await Room.updateOne({ _id: room._id }, { $inc: { occupied: -1 } }); // roll back
    throw err;
  }

  await allocation.populate(populate);
  res.json({ success: true, message: 'Room allotted', allocation });
});

// PUT /api/allocations/:id/reject     body: { remarks }     (warden, admin)
exports.reject = asyncHandler(async (req, res) => {
  const allocation = await Allocation.findById(req.params.id);
  if (!allocation) throw new ApiError(404, 'Allocation request not found');
  if (allocation.status !== 'requested') throw new ApiError(400, `Request is already ${allocation.status}`);
  allocation.status = 'rejected';
  allocation.remarks = req.body.remarks;
  await allocation.save();
  res.json({ success: true, message: 'Request rejected', allocation });
});

// PUT /api/allocations/:id/cancel     (student - own pending request)
exports.cancel = asyncHandler(async (req, res) => {
  const allocation = await Allocation.findById(req.params.id);
  if (!allocation) throw new ApiError(404, 'Allocation request not found');
  if (String(allocation.student) !== String(req.user._id)) throw new ApiError(403, 'Not your request');
  if (allocation.status !== 'requested') throw new ApiError(400, 'Only pending requests can be cancelled');
  allocation.status = 'cancelled';
  await allocation.save();
  res.json({ success: true, message: 'Request cancelled', allocation });
});

// PUT /api/allocations/:id/vacate     (student - own room, or warden/admin)
exports.vacate = asyncHandler(async (req, res) => {
  const allocation = await Allocation.findById(req.params.id);
  if (!allocation) throw new ApiError(404, 'Allocation not found');
  const isOwner = String(allocation.student) === String(req.user._id);
  if (req.user.role === 'student' && !isOwner) throw new ApiError(403, 'Not your allocation');
  if (allocation.status !== 'allotted') throw new ApiError(400, 'Only an allotted room can be vacated');

  // Free the bed (guarded so occupied never goes negative)
  await Room.updateOne({ _id: allocation.room, occupied: { $gt: 0 } }, { $inc: { occupied: -1 } });

  allocation.status = 'vacated';
  allocation.vacatedAt = new Date();
  if (req.body.remarks) allocation.remarks = req.body.remarks;
  await allocation.save();
  res.json({ success: true, message: 'Room vacated', allocation });
});
