import mongoose from 'mongoose';

const STATUSES = ['pending', 'approved', 'active', 'rejected', 'revoked', 'ended'];

const screenShareRequestSchema = new mongoose.Schema(
  {
    requesterId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    roomId: { type: mongoose.Schema.Types.ObjectId, ref: 'Conversation', default: null },
    status: { type: String, enum: STATUSES, default: 'pending', index: true },
    decidedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    decidedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

screenShareRequestSchema.index({ requesterId: 1, status: 1 });

export default mongoose.model('ScreenShareRequest', screenShareRequestSchema);
