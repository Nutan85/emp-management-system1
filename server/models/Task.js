import mongoose from 'mongoose';

const taskSchema = new mongoose.Schema(
  {
    employeeId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    title: { type: String, required: true, trim: true },
    detail: { type: String, default: '', trim: true },
    priority: { type: String, enum: ['Urgent', 'Normal', 'Low'], default: 'Normal' },
    status: { type: String, enum: ['Completed', 'Pending', 'In-progress'], default: 'Pending' },
    dueDate: { type: Date, required: true },
    targetDate: { type: Date, default: null },
    assignedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    assignedByName: { type: String, default: '', trim: true },
    assignedByRole: { type: String, default: '', trim: true },
    pendingReason: { type: String, default: '', trim: true },
    pendingReasonAt: { type: Date, default: null },
    seedTag: { type: String, default: '', trim: true },
  },
  { timestamps: true }
);

taskSchema.index({ employeeId: 1, status: 1 });
taskSchema.index({ status: 1, dueDate: 1 });

export default mongoose.model('Task', taskSchema);
