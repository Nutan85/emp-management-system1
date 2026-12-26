import mongoose from 'mongoose';

const locationSchema = new mongoose.Schema(
  {
    latitude: { type: Number, default: null },
    longitude: { type: Number, default: null },
    address: { type: String, default: '', trim: true },
    label: { type: String, default: '', trim: true },
  },
  { _id: false }
);

const contactSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    name: { type: String, default: '' },
    role: { type: String, default: '' },
    designation: { type: String, default: '' },
    department: { type: String, default: '' },
    employeeId: { type: String, default: '' },
    email: { type: String, default: '' },
    phone: { type: String, default: '' },
    profilePhoto: { type: String, default: '' },
  },
  { _id: false }
);

const pollOptionSchema = new mongoose.Schema(
  {
    text: { type: String, required: true, trim: true },
    votes: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
  },
  { _id: false }
);

const pollSchema = new mongoose.Schema(
  {
    question: { type: String, required: true, trim: true },
    options: [pollOptionSchema],
  },
  { _id: false }
);

const eventSchema = new mongoose.Schema(
  {
    title: { type: String, default: '', trim: true },
    startsAt: { type: Date, default: null },
    location: { type: String, default: '', trim: true },
    details: { type: String, default: '', trim: true },
  },
  { _id: false }
);

export const MESSAGE_TYPES = [
  'text',
  'image',
  'video',
  'audio',
  'document',
  'location',
  'contact',
  'poll',
  'event',
  'sticker',
  'notice',
];

const messageSchema = new mongoose.Schema(
  {
    roomId: { type: mongoose.Schema.Types.ObjectId, ref: 'Conversation', required: true },
    senderId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    type: { type: String, enum: MESSAGE_TYPES, default: 'text' },
    text: { type: String, default: '', trim: true },
    mediaUrl: { type: String, default: '' },
    mediaMime: { type: String, default: '' },
    mediaName: { type: String, default: '' },
    mediaSize: { type: Number, default: 0 },
    location: { type: locationSchema, default: undefined },
    contact: { type: contactSchema, default: undefined },
    poll: { type: pollSchema, default: undefined },
    event: { type: eventSchema, default: undefined },
    sticker: { type: String, default: '', trim: true },
    favoritedBy: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    pinnedBy: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    seedTag: { type: String, default: '', trim: true },
  },
  { timestamps: true }
);

messageSchema.index({ roomId: 1, updatedAt: 1 });
messageSchema.index({ roomId: 1, createdAt: -1 });

export default mongoose.model('Message', messageSchema);
