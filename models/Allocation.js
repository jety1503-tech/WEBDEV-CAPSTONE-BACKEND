const mongoose = require('mongoose');

// Lifecycle: requested -> allotted -> vacated
//            requested -> rejected | cancelled
const allocationSchema = new mongoose.Schema(
  {
    student: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    room: { type: mongoose.Schema.Types.ObjectId, ref: 'Room', default: null },
    status: {
      type: String,
      enum: ['requested', 'allotted', 'rejected', 'cancelled', 'vacated'],
      default: 'requested',
    },
    preferredHostel: { type: String, trim: true },
    note: { type: String, trim: true, maxlength: 300 },
    remarks: { type: String, trim: true, maxlength: 300 },
    allottedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    allottedAt: Date,
    vacatedAt: Date,
  },
  { timestamps: true }
);

allocationSchema.index({ student: 1, status: 1 });

module.exports = mongoose.model('Allocation', allocationSchema);
