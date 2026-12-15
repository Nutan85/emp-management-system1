import mongoose from 'mongoose';

const regularizationSchema = new mongoose.Schema(
  {
    employeeId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    managerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    date: { type: Date, required: true },
    requestedPunchInTime: { type: String, default: '', trim: true },
    requestedPunchOutTime: { type: String, default: '', trim: true },
    reason: { type: String, required: true, trim: true },
    status: {
      type: String,
      enum: ['Pending', 'Marked', 'Granted', 'Completed', 'Rejected'],
      default: 'Pending',
    },
    adminRemark: { type: String, default: '', trim: true },
    resolvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    resolvedByName: { type: String, default: '' },
    resolvedByRole: { type: String, default: '' },
    decidedAt: { type: Date, default: null },
    selfMarkedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

regularizationSchema.index({ employeeId: 1, date: 1 });
regularizationSchema.index({ status: 1, createdAt: -1 });

export default mongoose.model('AttendanceRegularization', regularizationSchema);
