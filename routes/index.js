const express = require('express');
const { protect, authorize } = require('../middleware/auth');

const auth = require('../controllers/authController');
const users = require('../controllers/userController');
const rooms = require('../controllers/roomController');
const alloc = require('../controllers/allocationController');
const complaints = require('../controllers/complaintController');
const stats = require('../controllers/statsController');

const router = express.Router();
const staff = authorize('warden', 'admin');

// ---- Auth ----
router.post('/auth/register', auth.register);
router.post('/auth/login', auth.login);
router.get('/auth/me', protect, auth.me);

// ---- Users (admin) ----
router.get('/users', protect, authorize('admin'), users.listUsers);
router.post('/users', protect, authorize('admin'), users.createUser);
router.delete('/users/:id', protect, authorize('admin'), users.deleteUser);

// ---- Rooms ----
router.get('/rooms/vacant', protect, rooms.vacantRooms);
router.get('/rooms/hostels', protect, rooms.hostels);
router.get('/rooms', protect, staff, rooms.listRooms);
router.post('/rooms', protect, staff, rooms.createRoom);
router.get('/rooms/:id', protect, staff, rooms.getRoom);
router.put('/rooms/:id', protect, staff, rooms.updateRoom);
router.delete('/rooms/:id', protect, authorize('admin'), rooms.deleteRoom);

// ---- Allocations ----
router.post('/allocations/request', protect, authorize('student'), alloc.requestRoom);
router.get('/allocations/my', protect, authorize('student'), alloc.myAllocations);
router.get('/allocations', protect, staff, alloc.listAllocations);
router.put('/allocations/:id/allot', protect, staff, alloc.allot);
router.put('/allocations/:id/reject', protect, staff, alloc.reject);
router.put('/allocations/:id/cancel', protect, authorize('student'), alloc.cancel);
router.put('/allocations/:id/vacate', protect, alloc.vacate);

// ---- Complaints ----
router.post('/complaints', protect, authorize('student'), complaints.createComplaint);
router.get('/complaints', protect, complaints.listComplaints);
router.get('/complaints/:id', protect, complaints.getComplaint);
router.put('/complaints/:id/status', protect, staff, complaints.updateStatus);
router.delete('/complaints/:id', protect, complaints.deleteComplaint);

// ---- Statistics (aggregation) ----
router.get('/stats/dashboard', protect, staff, stats.dashboard);
router.get('/stats/occupancy', protect, staff, stats.occupancyStats);
router.get('/stats/complaints', protect, staff, stats.complaintStats);

module.exports = router;
