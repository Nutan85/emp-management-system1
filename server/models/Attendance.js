import mongoose from 'mongoose';

const remarkSchema = new mongoose.Schema(
  {
    text: { type: String, required: true, trim: true },
    authorName: { type: String, default: 'Admin' },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: true }
);

const attendanceSchema = new mongoose.Schema(
  {
    employeeId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    managerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    date: { type: Date, required: true },
    punchInTime: { type: String, default: '' },
    punchOutTime: { type: String, default: '' },
    snapshotUrl: { type: String, default: '' },
    punchOutSnapshotUrl: { type: String, default: '' },
    punchInLocation: { type: String, default: '' },
    punchOutLocation: { type: String, default: '' },
    punchInAt: { type: Date },
    punchOutAt: { type: Date },
    punchInLat: { type: Number },
    punchInLng: { type: Number },
    punchInAccuracy: { type: Number },
    punchOutLat: { type: Number },
    punchOutLng: { type: Number },
    punchOutAccuracy: { type: Number },
    totalHours: { type: String, default: '' },
    breakHours: { type: String, default: '00h 00m' },
    isLate: { type: Boolean, default: false },
    lateMinutes: { type: Number, default: 0 },
    overtimeMinutes: { type: Number, default: 0 },
    overtimeReason: { type: String, default: '', trim: true },
    status: {
      type: String,
      enum: ['Present', 'Absent', 'Half Day', 'Late Commers', 'On Leave'],
      default: 'Present',
    },
    remarks: [remarkSchema],
    seedTag: { type: String, default: '', trim: true },
  },
  { timestamps: true }
);

attendanceSchema.index({ employeeId: 1, date: 1 }, { unique: true });
attendanceSchema.index({ managerId: 1, date: 1 });

export default mongoose.model('Attendance', attendanceSchema);
