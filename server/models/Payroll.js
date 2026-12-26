import mongoose from 'mongoose';

const payrollSchema = new mongoose.Schema(
  {
    employeeId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    month: { type: String, required: true, trim: true },
    totalWorkingDays: { type: Number, default: 0 },
    presentDays: { type: Number, default: 0 },
    absentDays: { type: Number, default: 0 },
    halfDays: { type: Number, default: 0 },
    paidLeaves: { type: Number, default: 0 },
    lateCount: { type: Number, default: 0 },
    latePenaltyAbsentDays: { type: Number, default: 0 },
    overtimeHours: { type: Number, default: 0 },
    basicPay: { type: Number, default: 0 },
    hra: { type: Number, default: 0 },
    allowances: { type: Number, default: 0 },
    overtimePay: { type: Number, default: 0 },
    attendanceDeduction: { type: Number, default: 0 },
    advanceDeduction: { type: Number, default: 0 },
    otherDeduction: { type: Number, default: 0 },
    grossPay: { type: Number, default: 0 },
    totalDeductions: { type: Number, default: 0 },
    netPay: { type: Number, default: 0 },
    status: { type: String, enum: ['Pending', 'Processing', 'Paid'], default: 'Pending' },
    receiptUrl: { type: String, default: '' },
    receiptName: { type: String, default: '', trim: true },
    uploadedAt: { type: Date },
    uploadedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    notes: { type: String, default: '', trim: true },
    seedTag: { type: String, default: '', trim: true },
  },
  { timestamps: true }
);

payrollSchema.index({ employeeId: 1, month: 1 }, { unique: true });

export default mongoose.model('Payroll', payrollSchema);
