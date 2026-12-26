import mongoose from 'mongoose';

const dailyWorkSchema = new mongoose.Schema(
  {
    employeeId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    managerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    date: { type: String, required: true, trim: true },
    summary: { type: String, required: true, trim: true },
    tasksWorkedOn: { type: String, default: '', trim: true },
    hoursSpent: { type: Number, default: 0, min: 0 },
    blockers: { type: String, default: '', trim: true },
    nextPlan: { type: String, default: '', trim: true },
    status: { type: String, enum: ['submitted', 'reviewed'], default: 'submitted' },
    managerRemark: { type: String, default: '', trim: true },
    adminRemark: { type: String, default: '', trim: true },
    reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    reviewedAt: { type: Date, default: null },
    seedTag: { type: String, default: '', trim: true },
  },
  { timestamps: true }
);

dailyWorkSchema.index({ employeeId: 1, date: 1 }, { unique: true });
dailyWorkSchema.index({ managerId: 1, date: -1 });

export default mongoose.model('DailyWork', dailyWorkSchema);
