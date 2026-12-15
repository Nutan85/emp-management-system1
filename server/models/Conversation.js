import mongoose from 'mongoose';

const conversationSchema = new mongoose.Schema(
  {
    type: { type: String, enum: ['organization', 'direct', 'group'], required: true },
    name: { type: String, default: '', trim: true },
    description: { type: String, default: '', trim: true },
    roomKey: { type: String, default: undefined, trim: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    members: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    lastMessageAt: { type: Date, default: null },
  },
  { timestamps: true }
);

conversationSchema.index({ roomKey: 1 }, { unique: true, sparse: true });
conversationSchema.index({ type: 1, members: 1 });
conversationSchema.index({ lastMessageAt: -1 });

export default mongoose.model('Conversation', conversationSchema);
