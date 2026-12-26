import mongoose from 'mongoose';

const leaveSchema = new mongoose.Schema(
  {
    employeeId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    managerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    leaveType: {
      type: String,
      enum: ['Casual Leave', 'Sick Leave', 'Comp Off', 'Earned Leave'],
      required: true,
    },
    startDate: { type: Date, required: true },
    endDate: { type: Date, required: true },
    reason: { type: String, required: true, trim: true },
    status: { type: String, enum: ['Pending', 'Approved', 'Rejected'], default: 'Pending' },
    remark: { type: String, default: '', trim: true },
    remarkBy: { type: String, default: '', trim: true },
    decidedAt: { type: Date },
    seedTag: { type: String, default: '', trim: true },
  },
  { timestamps: true }
);

leaveSchema.index({ employeeId: 1, status: 1 });
leaveSchema.index({ status: 1, createdAt: -1 });

export default mongoose.model('Leave', leaveSchema);
