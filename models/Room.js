const mongoose = require('mongoose');

// Hostel -> Block -> Room hierarchy is stored on the room document.
const roomSchema = new mongoose.Schema(
  {
    hostel: { type: String, required: [true, 'Hostel is required'], trim: true },
    block: { type: String, required: [true, 'Block is required'], trim: true, uppercase: true },
    roomNumber: { type: String, required: [true, 'Room number is required'], trim: true },
    floor: { type: Number, default: 0, min: 0 },
    capacity: {
      type: Number,
      required: [true, 'Capacity is required'],
      min: [1, 'Capacity must be at least 1'],
      max: [10, 'Capacity cannot exceed 10'],
    },
    occupied: { type: Number, default: 0, min: 0 },
  },
  { timestamps: true, toJSON: { virtuals: true }, toObject: { virtuals: true } }
);

// A room number is unique within a block of a hostel
roomSchema.index({ hostel: 1, block: 1, roomNumber: 1 }, { unique: true });

roomSchema.virtual('vacancies').get(function () {
  return this.capacity - this.occupied;
});

roomSchema.virtual('status').get(function () {
  if (this.occupied === 0) return 'empty';
  return this.occupied >= this.capacity ? 'full' : 'partial';
});

roomSchema.pre('validate', function (next) {
  if (this.occupied > this.capacity) {
    this.invalidate('occupied', 'Occupied cannot exceed capacity');
  }
  next();
});

module.exports = mongoose.model('Room', roomSchema);
