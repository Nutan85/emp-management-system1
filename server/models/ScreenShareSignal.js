import mongoose from 'mongoose';

const SIGNAL_TYPES = ['peer-join', 'offer', 'answer', 'ice', 'peer-left', 'stop'];

const screenShareSignalSchema = new mongoose.Schema(
  {
    sessionId: { type: mongoose.Schema.Types.ObjectId, ref: 'ScreenShareRequest', required: true, index: true },
    fromUserId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    // 'presenter' | 'all' | a user id string
    toUserId: { type: String, required: true },
    type: { type: String, enum: SIGNAL_TYPES, required: true },
    payload: { type: mongoose.Schema.Types.Mixed, default: null },
  },
  { timestamps: true }
);

// Signaling messages are transient — auto-expire shortly after creation.
screenShareSignalSchema.index({ createdAt: 1 }, { expireAfterSeconds: 300 });
screenShareSignalSchema.index({ sessionId: 1, createdAt: 1 });

export default mongoose.model('ScreenShareSignal', screenShareSignalSchema);
