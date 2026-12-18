import mongoose from 'mongoose';

// Per-user conversation state: hidden/archived chats, favourites, list tags
// and disappearing-message retention. One document per (user, room) pair.
const chatMemberStateSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    roomId: { type: mongoose.Schema.Types.ObjectId, ref: 'Conversation', required: true },
    hidden: { type: Boolean, default: false },
    favorite: { type: Boolean, default: false },
    listTag: { type: String, default: '', trim: true },
    disappearHours: { type: Number, default: 0, min: 0 },
  },
  { timestamps: true }
);

chatMemberStateSchema.index({ userId: 1, roomId: 1 }, { unique: true });
chatMemberStateSchema.index({ roomId: 1 });

export default mongoose.model('ChatMemberState', chatMemberStateSchema);
