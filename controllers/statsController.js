const Room = require('../models/Room');
const Complaint = require('../models/Complaint');
const Allocation = require('../models/Allocation');
const User = require('../models/User');
const { asyncHandler } = require('../utils/ApiError');

// Aggregation helpers ---------------------------------------------------------

const occupancyByHostel = () =>
  Room.aggregate([
    {
      $group: {
        _id: '$hostel',
        totalRooms: { $sum: 1 },
        totalCapacity: { $sum: '$capacity' },
        totalOccupied: { $sum: '$occupied' },
        vacantRooms: { $sum: { $cond: [{ $lt: ['$occupied', '$capacity'] }, 1, 0] } },
        fullRooms: { $sum: { $cond: [{ $gte: ['$occupied', '$capacity'] }, 1, 0] } },
      },
    },
    {
      $project: {
        _id: 0,
        hostel: '$_id',
        totalRooms: 1,
        totalCapacity: 1,
        totalOccupied: 1,
        vacantRooms: 1,
        fullRooms: 1,
        freeBeds: { $subtract: ['$totalCapacity', '$totalOccupied'] },
        occupancyPercent: {
          $round: [{ $multiply: [{ $divide: ['$totalOccupied', { $max: ['$totalCapacity', 1] }] }, 100] }, 1],
        },
      },
    },
    { $sort: { hostel: 1 } },
  ]);

const occupancyByBlock = () =>
  Room.aggregate([
    {
      $group: {
        _id: { hostel: '$hostel', block: '$block' },
        rooms: { $sum: 1 },
        capacity: { $sum: '$capacity' },
        occupied: { $sum: '$occupied' },
      },
    },
    {
      $project: {
        _id: 0,
        hostel: '$_id.hostel',
        block: '$_id.block',
        rooms: 1,
        capacity: 1,
        occupied: 1,
        occupancyPercent: { $round: [{ $multiply: [{ $divide: ['$occupied', { $max: ['$capacity', 1] }] }, 100] }, 1] },
      },
    },
    { $sort: { hostel: 1, block: 1 } },
  ]);

const countBy = (field) =>
  Complaint.aggregate([
    { $group: { _id: `$${field}`, count: { $sum: 1 } } },
    { $project: { _id: 0, [field]: '$_id', count: 1 } },
    { $sort: { count: -1 } },
  ]);

const resolutionTime = () =>
  Complaint.aggregate([
    { $match: { resolvedAt: { $exists: true, $ne: null } } },
    {
      $group: {
        _id: null,
        resolvedCount: { $sum: 1 },
        avgMs: { $avg: { $subtract: ['$resolvedAt', '$createdAt'] } },
      },
    },
    {
      $project: {
        _id: 0,
        resolvedCount: 1,
        avgResolutionHours: { $round: [{ $divide: ['$avgMs', 3600000] }, 2] },
      },
    },
  ]);

// Controllers ---------------------------------------------------------------

// GET /api/stats/occupancy     (warden, admin)
exports.occupancyStats = asyncHandler(async (req, res) => {
  const [byHostel, byBlock] = await Promise.all([occupancyByHostel(), occupancyByBlock()]);
  res.json({ success: true, byHostel, byBlock });
});

// GET /api/stats/complaints     (warden, admin)
exports.complaintStats = asyncHandler(async (req, res) => {
  const [byStatus, byCategory, byPriority, resolution] = await Promise.all([
    countBy('status'),
    countBy('category'),
    countBy('priority'),
    resolutionTime(),
  ]);
  res.json({
    success: true,
    byStatus,
    byCategory,
    byPriority,
    resolution: resolution[0] || { resolvedCount: 0, avgResolutionHours: 0 },
  });
});

// GET /api/stats/dashboard     (warden, admin) - everything the warden dashboard needs in one call
exports.dashboard = asyncHandler(async (req, res) => {
  const [byHostel, complaintStatus, urgentOpen, pendingRequests, students, openComplaints, vacantRooms] =
    await Promise.all([
      occupancyByHostel(),
      countBy('status'),
      Complaint.countDocuments({ status: { $in: ['open', 'in-progress'] }, priority: { $in: ['high', 'urgent'] } }),
      Allocation.countDocuments({ status: 'requested' }),
      User.countDocuments({ role: 'student' }),
      Complaint.find({ status: { $in: ['open', 'in-progress'] } })
        .populate('student', 'name rollNo')
        .populate('room', 'hostel block roomNumber')
        .sort({ createdAt: -1 })
        .limit(8),
      Room.find({ $expr: { $lt: ['$occupied', '$capacity'] } })
        .sort({ hostel: 1, block: 1, roomNumber: 1 })
        .limit(8),
    ]);

  const sum = (k) => byHostel.reduce((a, h) => a + h[k], 0);
  const totalCapacity = sum('totalCapacity');
  const totalOccupied = sum('totalOccupied');
  const statusMap = Object.fromEntries(complaintStatus.map((s) => [s.status, s.count]));

  res.json({
    success: true,
    summary: {
      students,
      totalRooms: sum('totalRooms'),
      totalCapacity,
      totalOccupied,
      freeBeds: totalCapacity - totalOccupied,
      vacantRooms: sum('vacantRooms'),
      occupancyPercent: totalCapacity ? Math.round((totalOccupied / totalCapacity) * 1000) / 10 : 0,
      pendingRequests,
      openComplaints: statusMap.open || 0,
      inProgressComplaints: statusMap['in-progress'] || 0,
      resolvedComplaints: (statusMap.resolved || 0) + (statusMap.closed || 0),
      urgentPending: urgentOpen,
    },
    occupancyByHostel: byHostel,
    openComplaints,
    vacantRooms,
  });
});
