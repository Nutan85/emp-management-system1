import mongoose from 'mongoose';

const expenseSchema = new mongoose.Schema(
  {
    employeeId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    managerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    projectName: { type: String, default: '', trim: true },
    projectCode: { type: String, default: '', trim: true },
    projectDetails: { type: String, default: '', trim: true },
    category: {
      type: String,
      enum: ['Travel', 'Food', 'Supplies', 'Loan', 'Other'],
      required: true,
    },
    amount: { type: Number, required: true, min: 0 },
    receiptFileUrl: { type: String, default: '' },
    description: { type: String, default: '', trim: true },
    expenseDate: { type: Date, default: Date.now },
    specialApproval: { type: Boolean, default: false },
    status: { type: String, enum: ['Pending', 'Approved', 'Rejected'], default: 'Pending' },
    remark: { type: String, default: '', trim: true },
    remarkBy: { type: String, default: '', trim: true },
    decidedAt: { type: Date },
    seedTag: { type: String, default: '', trim: true },
  },
  { timestamps: true }
);

expenseSchema.index({ employeeId: 1, status: 1 });
expenseSchema.index({ status: 1, createdAt: -1 });

export default mongoose.model('Expense', expenseSchema);
