const Room = require('../models/Room');
const { ApiError, asyncHandler } = require('../utils/ApiError');

const buildFilter = (q) => {
  const filter = {};
  if (q.hostel) filter.hostel = q.hostel;
  if (q.block) filter.block = String(q.block).toUpperCase();
  if (q.floor !== undefined && q.floor !== '') filter.floor = Number(q.floor);
  if (q.vacant === 'true') filter.$expr = { $lt: ['$occupied', '$capacity'] };
  if (q.full === 'true') filter.$expr = { $gte: ['$occupied', '$capacity'] };
  return filter;
};

// GET /api/rooms?hostel=&block=&floor=&vacant=true     (warden, admin)
exports.listRooms = asyncHandler(async (req, res) => {
  const rooms = await Room.find(buildFilter(req.query)).sort({ hostel: 1, block: 1, roomNumber: 1 });
  res.json({ success: true, count: rooms.length, rooms });
});

// GET /api/rooms/vacant     (any logged in user) - rooms that still have a free bed
exports.vacantRooms = asyncHandler(async (req, res) => {
  const filter = { $expr: { $lt: ['$occupied', '$capacity'] } };
  if (req.query.hostel) filter.hostel = req.query.hostel;
  const rooms = await Room.find(filter).sort({ hostel: 1, block: 1, roomNumber: 1 });
  res.json({ success: true, count: rooms.length, rooms });
});

// GET /api/rooms/hostels     (any logged in user) - distinct hostel names
exports.hostels = asyncHandler(async (req, res) => {
  const hostels = await Room.distinct('hostel');
  res.json({ success: true, hostels: hostels.sort() });
});

// GET /api/rooms/:id
exports.getRoom = asyncHandler(async (req, res) => {
  const room = await Room.findById(req.params.id);
  if (!room) throw new ApiError(404, 'Room not found');
  res.json({ success: true, room });
});

// POST /api/rooms     (warden, admin)
exports.createRoom = asyncHandler(async (req, res) => {
  const { hostel, block, roomNumber, floor, capacity } = req.body;
  const room = await Room.create({ hostel, block, roomNumber, floor, capacity });
  res.status(201).json({ success: true, room });
});

// PUT /api/rooms/:id     (warden, admin) - capacity can never go below current occupancy
exports.updateRoom = asyncHandler(async (req, res) => {
  const room = await Room.findById(req.params.id);
  if (!room) throw new ApiError(404, 'Room not found');

  const { hostel, block, roomNumber, floor, capacity } = req.body;
  if (capacity !== undefined && Number(capacity) < room.occupied) {
    throw new ApiError(400, `Capacity cannot be less than current occupancy (${room.occupied})`);
  }
  if (hostel !== undefined) room.hostel = hostel;
  if (block !== undefined) room.block = block;
  if (roomNumber !== undefined) room.roomNumber = roomNumber;
  if (floor !== undefined) room.floor = floor;
  if (capacity !== undefined) room.capacity = capacity;
  await room.save();
  res.json({ success: true, room });
});

// DELETE /api/rooms/:id     (admin) - only empty rooms
exports.deleteRoom = asyncHandler(async (req, res) => {
  const room = await Room.findById(req.params.id);
  if (!room) throw new ApiError(404, 'Room not found');
  if (room.occupied > 0) throw new ApiError(409, 'Room is occupied. Vacate students before deleting.');
  await room.deleteOne();
  res.json({ success: true, message: 'Room deleted' });
});
