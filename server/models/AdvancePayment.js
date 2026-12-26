import mongoose from 'mongoose';

const advancePaymentSchema = new mongoose.Schema(
  {
    employeeId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    amount: { type: Number, required: true, min: 0 },
    reason: { type: String, required: true, trim: true },
    installments: { type: Number, required: true, min: 1, max: 36 },
    installmentAmount: { type: Number, default: 0 },
    requiredDate: { type: Date, required: true },
    status: { type: String, enum: ['Pending', 'Approved', 'Rejected'], default: 'Pending' },
    remark: { type: String, default: '', trim: true },
    remarkBy: { type: String, default: '', trim: true },
    reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    reviewedByName: { type: String, default: '', trim: true },
    reviewedByRole: { type: String, default: '', trim: true },
    decidedAt: { type: Date },
    seedTag: { type: String, default: '', trim: true },
  },
  { timestamps: true }
);

advancePaymentSchema.index({ employeeId: 1, status: 1 });
advancePaymentSchema.index({ status: 1, requiredDate: 1 });

export default mongoose.model('AdvancePayment', advancePaymentSchema);
