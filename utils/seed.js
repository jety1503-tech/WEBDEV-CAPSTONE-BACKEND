// Run with:  npm run seed      (WARNING: wipes users, rooms, allocations, complaints)
require('dotenv').config();
const mongoose = require('mongoose');
const User = require('../models/User');
const Room = require('../models/Room');
const Allocation = require('../models/Allocation');
const Complaint = require('../models/Complaint');

(async () => {
  await mongoose.connect(process.env.MONGO_URI);
  await Promise.all([User.deleteMany(), Room.deleteMany(), Allocation.deleteMany(), Complaint.deleteMany()]);

  const admin = await User.create({ name: 'Super Admin', email: 'admin@hostelease.com', password: 'admin123', role: 'admin' });
  const warden = await User.create({ name: 'Mr. Sharma (Warden)', email: 'warden@hostelease.com', password: 'warden123', role: 'warden' });

  const students = [];
  const names = ['Aarav Mehta', 'Diya Patel', 'Rohan Gupta', 'Sneha Reddy', 'Kabir Singh', 'Ananya Iyer'];
  for (let i = 0; i < names.length; i++) {
    students.push(
      await User.create({
        name: names[i],
        email: `student${i + 1}@hostelease.com`,
        password: 'student123',
        role: 'student',
        rollNo: `CS2024${String(i + 1).padStart(3, '0')}`,
        phone: `98765432${String(10 + i)}`,
      })
    );
  }

  // 2 hostels x 2 blocks x 6 rooms
  const roomDocs = [];
  for (const hostel of ['Aryabhatta Hostel', 'Kalam Hostel']) {
    for (const block of ['A', 'B']) {
      for (let n = 1; n <= 6; n++) {
        roomDocs.push({
          hostel,
          block,
          roomNumber: `${n <= 3 ? 1 : 2}0${n <= 3 ? n : n - 3}`,
          floor: n <= 3 ? 1 : 2,
          capacity: n % 3 === 0 ? 3 : 2,
        });
      }
    }
  }
  const rooms = await Room.insertMany(roomDocs);

  // Allot the first 3 students, leave the others pending / without room
  for (let i = 0; i < 3; i++) {
    await Room.updateOne({ _id: rooms[i]._id }, { $inc: { occupied: 1 } });
    await Allocation.create({
      student: students[i]._id,
      room: rooms[i]._id,
      status: 'allotted',
      allottedBy: warden._id,
      allottedAt: new Date(),
    });
  }
  await Allocation.create({ student: students[3]._id, preferredHostel: 'Kalam Hostel', note: 'Prefer a ground-floor room' });
  await Allocation.create({ student: students[4]._id, preferredHostel: 'Aryabhatta Hostel' });

  const make = (s, i, extra) => Complaint.create({ student: students[s]._id, room: rooms[i]._id, ...extra });
  await make(0, 0, { title: 'Ceiling fan not working', description: 'The fan stopped rotating yesterday night.', category: 'electrical', priority: 'high' });
  await make(0, 0, { title: 'Wi-Fi very slow', description: 'Speed drops below 1 Mbps in the evening.', category: 'internet', priority: 'medium', status: 'in-progress', assignedTo: warden._id });
  await make(1, 1, { title: 'Water leakage in bathroom', description: 'Tap is leaking continuously.', category: 'plumbing', priority: 'urgent' });
  await make(2, 2, { title: 'Broken study chair', description: 'One leg of the chair is broken.', category: 'furniture', priority: 'low', status: 'resolved', resolvedAt: new Date(), resolutionNote: 'Chair replaced.' });

  console.log('\nSeed complete. Login credentials:');
  console.log('  admin   -> admin@hostelease.com   / admin123');
  console.log('  warden  -> warden@hostelease.com  / warden123');
  console.log('  student -> student1@hostelease.com / student123   (has a room)');
  console.log('  student -> student4@hostelease.com / student123   (pending request)');
  console.log('  student -> student6@hostelease.com / student123   (no request yet)\n');
  await mongoose.disconnect();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
