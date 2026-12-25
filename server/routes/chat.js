import fs from 'fs';
import mongoose from 'mongoose';
import { Router } from 'express';
import ChatMemberState from '../models/ChatMemberState.js';
import Conversation from '../models/Conversation.js';
import Message from '../models/Message.js';
import ScreenShareRequest from '../models/ScreenShareRequest.js';
import ScreenShareSignal from '../models/ScreenShareSignal.js';
import User from '../models/User.js';
import { requireAuth, requireAdmin } from '../middleware/auth.js';
import { chatUpload } from '../middleware/chatUpload.js';
import { refId } from '../utils/team.js';
import { saveUpload } from '../utils/mediaStore.js';
import { requireModule } from '../utils/permissions.js';

const router = Router();
router.use(requireAuth);
router.use(requireModule('chat'));

const SENDER_FIELDS = 'name role designation profilePhoto employeeId employeeCode';
const STAFF_ROLES = ['employee', 'manager', 'admin'];
// Only real, active, non-archived accounts may appear in chat pickers,
// direct chats, groups, forwards and shared contacts.
const ACTIVE_STAFF_FILTER = { role: { $in: STAFF_ROLES }, status: 'Active', isExEmployee: { $ne: true } };
const ROOM_POPULATE = [
  { path: 'members', select: SENDER_FIELDS },
  { path: 'createdBy', select: SENDER_FIELDS },
];
const MAX_TEXT = 2000;
const MAX_ATTACHMENT = 25 * 1024 * 1024;
const FILE_TYPES = ['image', 'video', 'audio', 'document'];

const httpError = (status, message) => Object.assign(new Error(message), { status });
const cleanText = (value, max) => String(value ?? '').trim().slice(0, max);
const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function typeFromMime(mime = '') {
  if (mime.startsWith('image/')) return 'image';
  if (mime.startsWith('video/')) return 'video';
  if (mime.startsWith('audio/')) return 'audio';
  return '';
}

function messagePreview(message) {
  if (!message) return '';
  const text = message.text || '';
  switch (message.type) {
    case 'text':
      return text;
    case 'image':
      return text ? `Photo: ${text}` : 'Photo';
    case 'video':
      return text ? `Video: ${text}` : 'Video';
    case 'audio':
      return text ? `Audio: ${text}` : 'Audio message';
    case 'document':
      return `Document: ${message.mediaName || 'file'}`;
    case 'location':
      return `Location: ${message.location?.label || message.location?.address || 'Shared location'}`;
    case 'contact':
      return `Contact: ${message.contact?.name || 'Colleague'}`;
    case 'poll':
      return `Poll: ${message.poll?.question || ''}`;
    case 'event':
      return `Event: ${message.event?.title || ''}`;
    case 'sticker':
      return `${message.sticker || ''} Sticker`.trim();
    case 'notice':
      return text;
    default:
      return text;
  }
}

function serializeLastMessage(message) {
  if (!message) return null;
  return {
    _id: message._id,
    type: message.type,
    preview: messagePreview(message),
    senderName: message.senderId?.name || 'Member',
    createdAt: message.createdAt,
  };
}

async function serializeRoom(room) {
  const obj = typeof room.toObject === 'function' ? room.toObject() : room;
  const last = await Message.findOne({ roomId: obj._id })
    .sort({ createdAt: -1 })
    .select('type text mediaName sticker location contact poll event senderId createdAt')
    .populate('senderId', 'name')
    .lean();
  return { ...obj, lastMessage: serializeLastMessage(last) };
}

async function ensureOrganizationRoom() {
  let room = await Conversation.findOne({ type: 'organization' });
  if (room) return room;
  try {
    room = await Conversation.create({
      type: 'organization',
      name: 'Organization',
      description: 'Company-wide channel for everyone at KP Industries',
      roomKey: 'organization',
    });
  } catch (error) {
    if (error?.code !== 11000) throw error;
    room = await Conversation.findOne({ roomKey: 'organization' });
  }
  return room;
}

const fetchPopulatedRoom = (id) => Conversation.findById(id).populate(ROOM_POPULATE);

function canAccessRoom(room, userId) {
  if (!room) return false;
  if (room.type === 'organization') return true;
  return (room.members || []).some((member) => refId(member) === String(userId));
}

async function findAccessibleRoom(id, userId) {
  if (!mongoose.isValidObjectId(id)) throw httpError(400, 'Invalid conversation id');
  const room = await fetchPopulatedRoom(id);
  if (!room) throw httpError(404, 'Conversation not found');
  if (!canAccessRoom(room, userId)) throw httpError(403, 'You are not a member of this conversation');
  return room;
}

function normalizeGroupName(value) {
  const name = cleanText(value, 80);
  if (name.length < 2) throw httpError(400, 'Group name must be at least 2 characters');
  return name;
}

function parseMemberIds(value) {
  if (!Array.isArray(value)) throw httpError(400, 'Select group members');
  const ids = [];
  for (const raw of value) {
    const id = String(raw || '').trim();
    if (!mongoose.isValidObjectId(id)) throw httpError(400, 'One or more selected members are invalid');
    if (!ids.includes(id)) ids.push(id);
  }
  return ids;
}

async function assertStaffUsers(ids) {
  if (!ids.length) return;
  const count = await User.countDocuments({ _id: { $in: ids }, ...ACTIVE_STAFF_FILTER });
  if (count !== ids.length) throw httpError(400, 'One or more selected members do not exist');
}

function discardUpload(req) {
  if (req.file?.path) fs.rmSync(req.file.path, { force: true });
}

async function loadMessages(roomId, afterParam, userId) {
  const after = afterParam ? new Date(afterParam) : null;
  if (after && Number.isNaN(after.getTime())) throw httpError(400, 'Invalid after timestamp');

  const state = userId
    ? await ChatMemberState.findOne({ userId, roomId }).select('disappearHours').lean()
    : null;
  const disappearCutoff =
    state?.disappearHours > 0 ? new Date(Date.now() - state.disappearHours * 3600 * 1000) : null;

  const filter = { roomId };
  if (after) filter.updatedAt = { $gt: after };
  if (disappearCutoff) {
    filter.createdAt = { $gte: disappearCutoff };
    if (after && after < disappearCutoff) filter.updatedAt = { $gt: disappearCutoff };
  }

  let messages;
  if (after && !disappearCutoff) {
    messages = await Message.find(filter)
      .sort({ updatedAt: 1 })
      .limit(200)
      .populate('senderId', SENDER_FIELDS);
  } else {
    messages = await Message.find(filter)
      .sort({ createdAt: -1 })
      .limit(100)
      .populate('senderId', SENDER_FIELDS);
    messages.reverse();
  }

  if (!userId || !messages.length) return messages;
  const flags = await Message.find({
    _id: { $in: messages.map((message) => message._id) },
    $or: [{ favoritedBy: userId }, { pinnedBy: userId }],
  })
    .select('_id favoritedBy pinnedBy')
    .lean();
  const flagMap = new Map(
    flags.map((flag) => [
      String(flag._id),
      {
        favorite: (flag.favoritedBy || []).some((id) => String(id) === String(userId)),
        pinned: (flag.pinnedBy || []).some((id) => String(id) === String(userId)),
      },
    ])
  );
  return messages.map((message) => {
    const obj = typeof message.toObject === 'function' ? message.toObject() : { ...message };
    const flag = flagMap.get(String(obj._id)) || {};
    return { ...obj, favorite: Boolean(flag.favorite), pinned: Boolean(flag.pinned) };
  });
}

function parsePollOptions(value) {
  let options = value;
  if (typeof options === 'string') {
    const trimmed = options.trim();
    try {
      options = JSON.parse(trimmed);
    } catch {
      options = trimmed.split('\n');
    }
  }
  if (!Array.isArray(options)) throw httpError(400, 'Add at least two poll options');
  const cleaned = options.map((option) => cleanText(option, 120)).filter(Boolean);
  if (cleaned.length < 2) throw httpError(400, 'Add at least two poll options');
  if (cleaned.length > 6) throw httpError(400, 'A poll can have at most six options');
  return cleaned.map((text) => ({ text, votes: [] }));
}

function parseLocation(body) {
  const rawLat = body.latitude;
  const rawLng = body.longitude;
  const hasLat = rawLat !== undefined && rawLat !== null && String(rawLat).trim() !== '';
  const hasLng = rawLng !== undefined && rawLng !== null && String(rawLng).trim() !== '';
  let latitude = null;
  let longitude = null;
  if (hasLat || hasLng) {
    if (!hasLat || !hasLng) throw httpError(400, 'Enter both latitude and longitude');
    latitude = Number(rawLat);
    longitude = Number(rawLng);
    if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90) {
      throw httpError(400, 'Latitude must be between -90 and 90');
    }
    if (!Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
      throw httpError(400, 'Longitude must be between -180 and 180');
    }
  }
  const address = cleanText(body.address, 300);
  const label = cleanText(body.label, 120);
  if (latitude == null && !address) {
    throw httpError(400, 'Share your current location or enter an address');
  }
  return { latitude, longitude, address, label };
}

async function buildMessage(req, roomId) {
  const file = req.file;
  const text = cleanText(req.body.text, MAX_TEXT);
  const requestedType = cleanText(req.body.type, 20).toLowerCase();
  const payload = { roomId, senderId: req.user.id, text: '' };

  if (file) {
    if (file.size > MAX_ATTACHMENT) throw httpError(400, 'Chat attachment exceeds the 25MB limit');
    payload.type = typeFromMime(file.mimetype) || 'document';
    payload.text = text;
    payload.mediaUrl = `/api/media/${await saveUpload(file, req.user.id)}`;
    payload.mediaMime = file.mimetype;
    payload.mediaName = cleanText(file.originalname, 180) || file.filename;
    payload.mediaSize = file.size;
  } else if (!requestedType || requestedType === 'text') {
    if (!text) throw httpError(400, 'Write a message or attach a file');
    payload.type = 'text';
    payload.text = text;
  } else if (FILE_TYPES.includes(requestedType)) {
    throw httpError(400, 'Attach a file to send this message');
  } else if (requestedType === 'notice') {
    const notice = cleanText(req.body.text, 300);
    if (!notice) throw httpError(400, 'Notice text is required');
    payload.type = 'notice';
    payload.text = notice;
  } else if (requestedType === 'sticker') {
    const sticker = cleanText(req.body.sticker || text, 32);
    if (!sticker) throw httpError(400, 'Pick a sticker to send');
    payload.type = 'sticker';
    payload.sticker = sticker;
  } else if (requestedType === 'poll') {
    const question = cleanText(req.body.question, 200);
    if (!question) throw httpError(400, 'Add a poll question');
    payload.type = 'poll';
    payload.poll = { question, options: parsePollOptions(req.body.options) };
  } else if (requestedType === 'event') {
    const title = cleanText(req.body.title, 120);
    if (!title) throw httpError(400, 'Add an event title');
    const startsAt = new Date(req.body.startsAt);
    if (!req.body.startsAt || Number.isNaN(startsAt.getTime())) {
      throw httpError(400, 'Choose a valid event date and time');
    }
    payload.type = 'event';
    payload.event = {
      title,
      startsAt,
      location: cleanText(req.body.location, 160),
      details: cleanText(req.body.details, 1000),
    };
  } else if (requestedType === 'location') {
    payload.type = 'location';
    payload.location = parseLocation(req.body);
  } else if (requestedType === 'contact') {
    const targetId = String(req.body.userId || '').trim();
    if (!mongoose.isValidObjectId(targetId)) throw httpError(400, 'Select a colleague to share');
    const contactUser = await User.findOne({ _id: targetId, ...ACTIVE_STAFF_FILTER });
    if (!contactUser) throw httpError(404, 'Colleague not found');
    payload.type = 'contact';
    payload.contact = {
      userId: contactUser._id,
      name: contactUser.name,
      role: contactUser.role,
      designation: contactUser.designation,
      department: contactUser.department,
      employeeId: contactUser.employeeCode || contactUser.employeeId,
      email: contactUser.email,
      phone: contactUser.phone,
      profilePhoto: contactUser.profilePhoto,
    };
  } else {
    throw httpError(400, 'Unsupported message type');
  }

  const created = await Message.create(payload);
  await Conversation.updateOne({ _id: roomId }, { $set: { lastMessageAt: created.createdAt } });
  // A fresh message un-hides the conversation for members who archived it.
  await ChatMemberState.updateMany(
    { roomId, hidden: true },
    { $set: { hidden: false } }
  ).catch(() => {});
  return Message.findById(created._id).populate('senderId', SENDER_FIELDS);
}

// Organization directory for direct chats, groups and contact cards.
router.get('/users', async (req, res, next) => {
  try {
    const search = cleanText(req.query.search, 80);
    const filter = { ...ACTIVE_STAFF_FILTER };
    if (search) {
      const rx = new RegExp(escapeRegex(search), 'i');
      filter.$or = [
        { name: rx },
        { email: rx },
        { employeeId: rx },
        { employeeCode: rx },
        { designation: rx },
        { department: rx },
        { role: rx },
      ];
    }
    const users = await User.find(filter)
      .select(`${SENDER_FIELDS} email department phone branch status`)
      .sort({ name: 1 });
    res.json({ users: users.filter((person) => String(person._id) !== String(req.user.id)) });
  } catch (error) {
    next(error);
  }
});

async function ensureDirectRoom(ownerId, targetId) {
  const pair = [String(ownerId), String(targetId)].sort();
  const roomKey = `direct:${pair.join(':')}`;
  let room = await Conversation.findOne({ roomKey });
  if (!room) {
    try {
      room = await Conversation.create({
        type: 'direct',
        name: '',
        roomKey,
        createdBy: ownerId,
        members: pair,
      });
    } catch (error) {
      if (error?.code !== 11000) throw error;
      room = await Conversation.findOne({ roomKey });
    }
  }
  return room;
}

router.post('/direct', async (req, res, next) => {
  try {
    const targetId = String(req.body.userId || '').trim();
    if (!mongoose.isValidObjectId(targetId)) throw httpError(400, 'Choose a colleague to chat with');
    if (targetId === String(req.user.id)) throw httpError(400, 'You cannot start a direct chat with yourself');
    const target = await User.findOne({ _id: targetId, ...ACTIVE_STAFF_FILTER }).select('_id');
    if (!target) throw httpError(404, 'Colleague not found');
    const room = await ensureDirectRoom(req.user.id, targetId);
    const populated = await fetchPopulatedRoom(room._id);
    res.json({ room: await serializeRoom(populated) });
  } catch (error) {
    next(error);
  }
});

router.get('/rooms', async (req, res, next) => {
  try {
    const organization = await ensureOrganizationRoom();
    const [orgRoom, rooms] = await Promise.all([
      fetchPopulatedRoom(organization._id),
      Conversation.find({ type: { $in: ['direct', 'group'] }, members: req.user.id })
        .populate(ROOM_POPULATE)
        .sort({ lastMessageAt: -1, updatedAt: -1 }),
    ]);
    const all = [orgRoom, ...rooms].filter(Boolean);
    const states = await ChatMemberState.find({ userId: req.user.id }).lean();
    const stateMap = new Map(states.map((state) => [String(state.roomId), state]));
    const payload = await Promise.all(
      all
        .filter((room) => room.type === 'organization' || !stateMap.get(String(room._id))?.hidden)
        .map(async (room) => {
          const serialized = await serializeRoom(room);
          const state = stateMap.get(String(room._id));
          if (state) {
            serialized.state = {
              hidden: state.hidden,
              favorite: state.favorite,
              listTag: state.listTag || '',
              disappearHours: state.disappearHours || 0,
            };
          }
          return serialized;
        })
    );
    res.json({ rooms: payload });
  } catch (error) {
    next(error);
  }
});

router.post('/rooms', async (req, res, next) => {
  try {
    if (!['admin', 'manager'].includes(req.user.role)) {
      throw httpError(403, 'Only admins and managers can create groups');
    }
    const name = normalizeGroupName(req.body.name);
    const selected = parseMemberIds(req.body.memberIds);
    const memberIds = [...new Set([String(req.user.id), ...selected])];
    if (memberIds.length < 2) throw httpError(400, 'Select at least one colleague for the group');
    await assertStaffUsers(memberIds);
    const created = await Conversation.create({
      type: 'group',
      name,
      createdBy: req.user.id,
      members: memberIds,
    });
    const room = await fetchPopulatedRoom(created._id);
    res.status(201).json({ room: await serializeRoom(room) });
  } catch (error) {
    next(error);
  }
});

router.get('/rooms/:id', async (req, res, next) => {
  try {
    const room = await findAccessibleRoom(req.params.id, req.user.id);
    const serialized = await serializeRoom(room);
    const state = await ChatMemberState.findOne({ userId: req.user.id, roomId: room._id }).lean();
    if (state) {
      serialized.state = {
        hidden: state.hidden,
        favorite: state.favorite,
        listTag: state.listTag || '',
        disappearHours: state.disappearHours || 0,
      };
    }
    res.json({ room: serialized });
  } catch (error) {
    next(error);
  }
});

router.patch('/rooms/:id', async (req, res, next) => {
  try {
    const accessible = await findAccessibleRoom(req.params.id, req.user.id);
    if (accessible.type !== 'group') {
      throw httpError(400, 'Only group chats can be renamed or have members changed');
    }
    const updates = {};
    if (req.body.name !== undefined) updates.name = normalizeGroupName(req.body.name);
    if (req.body.memberIds !== undefined) {
      const ids = parseMemberIds(req.body.memberIds);
      if (!ids.length) throw httpError(400, 'A group must keep at least one member');
      await assertStaffUsers(ids);
      updates.members = ids;
    }
    if (!Object.keys(updates).length) throw httpError(400, 'Nothing to update');
    await Conversation.updateOne({ _id: accessible._id }, { $set: updates });
    const room = await fetchPopulatedRoom(accessible._id);
    res.json({ room: await serializeRoom(room) });
  } catch (error) {
    next(error);
  }
});

router.get('/rooms/:id/messages', async (req, res, next) => {
  try {
    const room = await findAccessibleRoom(req.params.id, req.user.id);
    res.json({ messages: await loadMessages(room._id, req.query.after, req.user.id) });
  } catch (error) {
    next(error);
  }
});

router.post('/rooms/:id/messages', chatUpload.single('file'), async (req, res, next) => {
  try {
    const room = await findAccessibleRoom(req.params.id, req.user.id);
    const message = await buildMessage(req, room._id);
    res.status(201).json({ message });
  } catch (error) {
    discardUpload(req);
    next(error);
  }
});

// Delete selected messages or clear the whole conversation for room members.
router.delete('/rooms/:id/messages', async (req, res, next) => {
  try {
    const room = await findAccessibleRoom(req.params.id, req.user.id);
    const clearAll = req.body?.all === true;
    let filter;
    if (clearAll) {
      filter = { roomId: room._id };
    } else {
      const ids = Array.isArray(req.body?.messageIds) ? req.body.messageIds : [];
      const validIds = ids.filter((id) => mongoose.isValidObjectId(String(id)));
      if (!validIds.length) throw httpError(400, 'Select at least one message to delete');
      if (validIds.length > 200) throw httpError(400, 'Too many messages selected');
      filter = { roomId: room._id, _id: { $in: validIds } };
    }
    const result = await Message.deleteMany(filter);
    const latest = await Message.findOne({ roomId: room._id })
      .sort({ createdAt: -1 })
      .select('createdAt');
    await Conversation.updateOne(
      { _id: room._id },
      { $set: { lastMessageAt: latest?.createdAt || new Date(0) } }
    );
    res.json({ deleted: result.deletedCount || 0 });
  } catch (error) {
    next(error);
  }
});

router.post('/messages/:id/vote', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) throw httpError(400, 'Invalid message id');
    const message = await Message.findById(req.params.id);
    if (!message) throw httpError(404, 'Message not found');
    await findAccessibleRoom(message.roomId, req.user.id);
    if (message.type !== 'poll' || !message.poll) throw httpError(400, 'Only polls can be voted on');
    const optionIndex = Number(req.body.optionIndex);
    if (!Number.isInteger(optionIndex) || optionIndex < 0 || optionIndex >= message.poll.options.length) {
      throw httpError(400, 'Choose a valid poll option');
    }
    const voterId = new mongoose.Types.ObjectId(req.user.id);
    const selected = message.poll.options[optionIndex];
    const alreadyVoted = selected.votes.some((vote) => String(vote) === String(voterId));
    message.poll.options.forEach((option, index) => {
      option.votes = option.votes.filter((vote) => String(vote) !== String(voterId));
      if (index === optionIndex && !alreadyVoted) option.votes.push(voterId);
    });
    message.markModified('poll');
    await message.save();
    const populated = await Message.findById(message._id).populate('senderId', SENDER_FIELDS);
    res.json({ message: populated });
  } catch (error) {
    next(error);
  }
});

// ---- Screen share approval workflow ----

const SHARE_REQUESTER_FIELDS = 'name role designation profilePhoto employeeId employeeCode';
const OPEN_SHARE_STATUSES = ['pending', 'approved', 'active'];

function serializeShareRequest(request) {
  const obj = typeof request.toObject === 'function' ? request.toObject() : request;
  return obj;
}

async function findShareRequest(id) {
  if (!mongoose.isValidObjectId(id)) throw httpError(400, 'Invalid share request id');
  const request = await ScreenShareRequest.findById(id).populate('requesterId', SHARE_REQUESTER_FIELDS);
  if (!request) throw httpError(404, 'Share request not found');
  return request;
}

// Requester creates (or fetches their open) screen share request.
router.post('/screen-share', async (req, res, next) => {
  try {
    const existing = await ScreenShareRequest.findOne({
      requesterId: req.user.id,
      status: { $in: OPEN_SHARE_STATUSES },
    }).populate('requesterId', SHARE_REQUESTER_FIELDS);
    if (existing) return res.json({ request: serializeShareRequest(existing) });

    let roomId = null;
    if (req.body.roomId) {
      const room = await findAccessibleRoom(req.body.roomId, req.user.id);
      roomId = room._id;
    }
    const request = await ScreenShareRequest.create({ requesterId: req.user.id, roomId });
    const populated = await ScreenShareRequest.findById(request._id).populate(
      'requesterId',
      SHARE_REQUESTER_FIELDS
    );
    res.status(201).json({ request: serializeShareRequest(populated) });
  } catch (error) {
    next(error);
  }
});

// Requester's own latest request (polled while waiting / sharing).
router.get('/screen-share/mine', async (req, res, next) => {
  try {
    const request = await ScreenShareRequest.findOne({ requesterId: req.user.id })
      .sort({ createdAt: -1 })
      .populate('requesterId', SHARE_REQUESTER_FIELDS);
    res.json({ request: request ? serializeShareRequest(request) : null });
  } catch (error) {
    next(error);
  }
});

// Admin: pending approvals + active shares (for banner and revoke).
router.get('/screen-share/pending', requireAdmin, async (_req, res, next) => {
  try {
    const requests = await ScreenShareRequest.find({ status: { $in: ['pending', 'active'] } })
      .sort({ createdAt: 1 })
      .populate('requesterId', SHARE_REQUESTER_FIELDS);
    res.json({ requests: requests.map(serializeShareRequest) });
  } catch (error) {
    next(error);
  }
});

router.post('/screen-share/:id/approve', requireAdmin, async (req, res, next) => {
  try {
    const request = await findShareRequest(req.params.id);
    if (request.status !== 'pending') throw httpError(400, 'Only pending requests can be approved');
    request.status = 'approved';
    request.decidedBy = req.user.id;
    request.decidedAt = new Date();
    await request.save();
    res.json({ request: serializeShareRequest(request) });
  } catch (error) {
    next(error);
  }
});

router.post('/screen-share/:id/reject', requireAdmin, async (req, res, next) => {
  try {
    const request = await findShareRequest(req.params.id);
    if (request.status !== 'pending') throw httpError(400, 'Only pending requests can be rejected');
    request.status = 'rejected';
    request.decidedBy = req.user.id;
    request.decidedAt = new Date();
    await request.save();
    res.json({ request: serializeShareRequest(request) });
  } catch (error) {
    next(error);
  }
});

// Requester marks their approved request as actively sharing.
router.post('/screen-share/:id/activate', async (req, res, next) => {
  try {
    const request = await findShareRequest(req.params.id);
    if (String(request.requesterId?._id || request.requesterId) !== String(req.user.id)) {
      throw httpError(403, 'Only the requester can activate this share');
    }
    if (request.status !== 'approved') throw httpError(400, 'Share request is not approved');
    if (req.body.roomId) {
      const room = await findAccessibleRoom(req.body.roomId, req.user.id);
      request.roomId = room._id;
    }
    request.status = 'active';
    await request.save();
    res.json({ request: serializeShareRequest(request) });
  } catch (error) {
    next(error);
  }
});

// Owner ends their own request; admin can revoke an approved/active share.
router.post('/screen-share/:id/stop', async (req, res, next) => {
  try {
    const request = await findShareRequest(req.params.id);
    const isOwner = String(request.requesterId?._id || request.requesterId) === String(req.user.id);
    const isAdmin = req.user.role === 'admin';
    if (!isOwner && !isAdmin) throw httpError(403, 'You cannot stop this share request');
    if (!OPEN_SHARE_STATUSES.includes(request.status)) {
      throw httpError(400, 'This share request is already closed');
    }
    request.status = isAdmin && !isOwner ? 'revoked' : 'ended';
    request.decidedBy = req.user.id;
    request.decidedAt = new Date();
    await request.save();
    await ScreenShareSignal.create({
      sessionId: request._id,
      fromUserId: req.user.id,
      toUserId: 'all',
      type: 'stop',
      payload: { status: request.status },
    }).catch(() => {});
    res.json({ request: serializeShareRequest(request) });
  } catch (error) {
    next(error);
  }
});

// Active screen-share sessions visible to every participant (for viewer banners).
router.get('/screen-share/active', async (req, res, next) => {
  try {
    const requests = await ScreenShareRequest.find({ status: 'active' })
      .sort({ createdAt: -1 })
      .limit(20)
      .populate('requesterId', SHARE_REQUESTER_FIELDS);
    res.json({ sessions: requests.map(serializeShareRequest) });
  } catch (error) {
    next(error);
  }
});

const SIGNAL_TYPES = ['peer-join', 'offer', 'answer', 'ice', 'peer-left', 'stop'];
const SIGNAL_TARGETS = new Set(['presenter', 'all']);

function isValidSignalTarget(value) {
  return SIGNAL_TARGETS.has(value) || mongoose.isValidObjectId(String(value));
}

// WebRTC signaling over MongoDB (works on serverless where sockets are unavailable).
router.post('/screen-share/:id/signal', async (req, res, next) => {
  try {
    const request = await findShareRequest(req.params.id);
    if (!['approved', 'active'].includes(request.status)) {
      throw httpError(400, 'Screen share session is not open for signaling');
    }
    const { type, to, payload } = req.body || {};
    if (!SIGNAL_TYPES.includes(type)) throw httpError(400, 'Unsupported signal type');
    if (!isValidSignalTarget(to)) throw httpError(400, 'Invalid signal target');
    if (payload !== undefined && payload !== null && (typeof payload !== 'object' || JSON.stringify(payload).length > 128 * 1024)) {
      throw httpError(400, 'Signal payload is too large');
    }
    const signal = await ScreenShareSignal.create({
      sessionId: request._id,
      fromUserId: req.user.id,
      toUserId: String(to),
      type,
      payload: payload ?? null,
    });
    res.status(201).json({ signal });
  } catch (error) {
    next(error);
  }
});

// Poll for signals addressed to me, broadcast to everyone, or to the presenter role.
router.get('/screen-share/signals', async (req, res, next) => {
  try {
    const afterParam = cleanText(req.query.after, 40);
    const after = afterParam ? new Date(afterParam) : null;
    if (after && Number.isNaN(after.getTime())) throw httpError(400, 'Invalid after timestamp');

    const or = [{ toUserId: String(req.user.id) }, { toUserId: 'all' }];
    const mySessions = await ScreenShareRequest.find({
      requesterId: req.user.id,
      status: { $in: ['approved', 'active'] },
    }).select('_id');
    if (mySessions.length) {
      or.push({ toUserId: 'presenter', sessionId: { $in: mySessions.map((s) => s._id) } });
    }

    const filter = { $or: or };
    if (after) filter.createdAt = { $gt: after };
    const signals = await ScreenShareSignal.find(filter)
      .sort({ createdAt: 1 })
      .limit(200)
      .populate('fromUserId', SHARE_REQUESTER_FIELDS);
    res.json({ signals });
  } catch (error) {
    next(error);
  }
});

// ---- Per-message favorite / pin / forward ----

async function findMessageInAccessibleRoom(id, userId) {
  if (!mongoose.isValidObjectId(id)) throw httpError(400, 'Invalid message id');
  const message = await Message.findById(id);
  if (!message) throw httpError(404, 'Message not found');
  await findAccessibleRoom(message.roomId, userId);
  return message;
}

async function toggleMessageFlag(req, res, next, field) {
  try {
    const message = await findMessageInAccessibleRoom(req.params.id, req.user.id);
    const enable = req.body?.[field] !== false;
    await Message.updateOne(
      { _id: message._id },
      enable
        ? { $addToSet: { [field]: req.user.id } }
        : { $pull: { [field]: req.user.id } }
    );
    const populated = await Message.findById(message._id).populate('senderId', SENDER_FIELDS).lean();
    const ids = populated[field] || [];
    res.json({
      message: {
        ...populated,
        favorite: field === 'favoritedBy' && ids.some((id) => String(id) === String(req.user.id)),
        pinned: field === 'pinnedBy' && ids.some((id) => String(id) === String(req.user.id)),
      },
    });
  } catch (error) {
    next(error);
  }
}

router.patch('/messages/:id/favorite', (req, res, next) =>
  toggleMessageFlag(req, res, next, 'favoritedBy')
);
router.patch('/messages/:id/pin', (req, res, next) =>
  toggleMessageFlag(req, res, next, 'pinnedBy')
);

const FORWARDABLE_TYPES = ['text', 'image', 'video', 'audio', 'document', 'location', 'contact', 'poll', 'event', 'sticker'];

router.post('/messages/forward', async (req, res, next) => {
  try {
    const roomIds = Array.isArray(req.body?.roomIds) ? req.body.roomIds : [];
    const userIds = Array.isArray(req.body?.userIds) ? req.body.userIds : [];
    const singleRoom = req.body?.roomId ? [req.body.roomId] : [];
    const targets = [...new Set([...singleRoom, ...roomIds])].slice(0, 20);
    const people = [...new Set(userIds.filter((id) => mongoose.isValidObjectId(String(id))))]
      .filter((id) => String(id) !== String(req.user.id))
      .slice(0, 20);
    if (!targets.length && !people.length) {
      throw httpError(400, 'Choose at least one chat or colleague to forward to');
    }

    // Resolve group/room targets and create direct rooms for people on demand.
    const targetRooms = [];
    for (const id of targets) {
      targetRooms.push(await findAccessibleRoom(id, req.user.id));
    }
    for (const id of people) {
      const target = await User.findOne({ _id: id, ...ACTIVE_STAFF_FILTER }).select('_id');
      if (!target) continue;
      const room = await ensureDirectRoom(req.user.id, id);
      targetRooms.push(await fetchPopulatedRoom(room._id));
    }
    const seenRooms = new Set();
    const uniqueRooms = targetRooms.filter((room) => {
      const key = String(room._id);
      if (seenRooms.has(key)) return false;
      seenRooms.add(key);
      return true;
    });
    if (!uniqueRooms.length) throw httpError(400, 'No valid forward targets');

    const ids = Array.isArray(req.body?.messageIds) ? req.body.messageIds : [];
    const validIds = [...new Set(ids.filter((id) => mongoose.isValidObjectId(String(id))))].slice(0, 20);
    if (!validIds.length) throw httpError(400, 'Select at least one message to forward');

    const sources = await Message.find({ _id: { $in: validIds } });
    const forwarded = [];
    const copies = [];
    for (const source of sources) {
      await findAccessibleRoom(source.roomId, req.user.id);
      if (!FORWARDABLE_TYPES.includes(source.type)) continue;
      for (const room of uniqueRooms) {
        copies.push({
          roomId: room._id,
          senderId: req.user.id,
          type: source.type,
          text: source.text,
          mediaUrl: source.mediaUrl,
          mediaMime: source.mediaMime,
          mediaName: source.mediaName,
          mediaSize: source.mediaSize,
          location: source.location,
          contact: source.contact,
          poll:
            source.type === 'poll'
              ? {
                  question: source.poll?.question,
                  options: (source.poll?.options || []).map((o) => ({ text: o.text, votes: [] })),
                }
              : undefined,
          event: source.event,
          sticker: source.sticker,
        });
      }
    }
    if (!copies.length) throw httpError(400, 'None of the selected messages can be forwarded');
    const created = await Message.insertMany(copies);
    forwarded.push(...created);
    const lastByRoom = new Map();
    for (const copy of created) {
      const key = String(copy.roomId);
      const existing = lastByRoom.get(key);
      if (!existing || copy.createdAt > existing) lastByRoom.set(key, copy.createdAt);
    }
    await Promise.all(
      [...lastByRoom.entries()].map(([roomId, lastMessageAt]) =>
        Conversation.updateOne({ _id: roomId }, { $set: { lastMessageAt } })
      )
    );
    await ChatMemberState.updateMany(
      { roomId: { $in: [...lastByRoom.keys()] }, hidden: true },
      { $set: { hidden: false } }
    ).catch(() => {});
    const populated = await Message.find({ _id: { $in: created.map((m) => m._id) } })
      .sort({ createdAt: 1 })
      .populate('senderId', SENDER_FIELDS);
    res.status(201).json({
      messages: populated,
      roomIds: uniqueRooms.map((room) => room._id),
      count: created.length,
    });
  } catch (error) {
    next(error);
  }
});

// ---- Per-user conversation state (favourite, list tag, disappearing, hide) ----

const DISAPPEAR_OPTIONS = [0, 24, 168, 720];

router.put('/rooms/:id/state', async (req, res, next) => {
  try {
    const room = await findAccessibleRoom(req.params.id, req.user.id);
    const update = {};
    if (req.body.hidden !== undefined) update.hidden = room.type === 'organization' ? false : Boolean(req.body.hidden);
    if (req.body.favorite !== undefined) update.favorite = Boolean(req.body.favorite);
    if (req.body.listTag !== undefined) update.listTag = cleanText(req.body.listTag, 40);
    if (req.body.disappearHours !== undefined) {
      const hours = Number(req.body.disappearHours);
      if (!DISAPPEAR_OPTIONS.includes(hours)) throw httpError(400, 'Invalid disappearing message duration');
      update.disappearHours = hours;
    }
    if (!Object.keys(update).length) throw httpError(400, 'Nothing to update');
    const state = await ChatMemberState.findOneAndUpdate(
      { userId: req.user.id, roomId: room._id },
      { $set: update },
      { upsert: true, new: true }
    );
    res.json({
      state: {
        hidden: state.hidden,
        favorite: state.favorite,
        listTag: state.listTag || '',
        disappearHours: state.disappearHours || 0,
      },
    });
  } catch (error) {
    next(error);
  }
});

router.post('/rooms/:id/exit', async (req, res, next) => {
  try {
    const room = await findAccessibleRoom(req.params.id, req.user.id);
    if (room.type !== 'group') throw httpError(400, 'Only group chats can be exited');
    const remaining = (room.members || []).filter((member) => String(member._id || member) !== String(req.user.id));
    if (!remaining.length) throw httpError(400, 'You are the last member of this group');
    await Conversation.updateOne({ _id: room._id }, { $set: { members: remaining } });
    await ChatMemberState.deleteOne({ userId: req.user.id, roomId: room._id }).catch(() => {});
    res.json({ ok: true });
  } catch (error) {
    next(error);
  }
});

// ---- Info drawer payload: members, media, links, docs, starred ----

const URL_RE = /https?:\/\/[^\s<>)"']+/g;

router.get('/rooms/:id/info', async (req, res, next) => {
  try {
    const room = await findAccessibleRoom(req.params.id, req.user.id);
    const memberIds = (room.members || []).map((member) => member._id || member);
    const [members, media, texts, starred] = await Promise.all([
      memberIds.length
        ? User.find({ _id: { $in: memberIds } })
            .select('name role designation department phone email profilePhoto employeeCode employeeId')
            .sort({ name: 1 })
            .lean()
        : Promise.resolve([]),
      Message.find({ roomId: room._id, mediaUrl: { $nin: ['', null] } })
        .sort({ createdAt: -1 })
        .limit(60)
        .populate('senderId', 'name')
        .select('type text mediaUrl mediaMime mediaName mediaSize createdAt senderId')
        .lean(),
      Message.find({ roomId: room._id })
        .sort({ createdAt: -1 })
        .limit(300)
        .populate('senderId', 'name')
        .select('type text mediaName mediaUrl createdAt senderId')
        .lean(),
      Message.find({ roomId: room._id, favoritedBy: req.user.id })
        .sort({ createdAt: -1 })
        .limit(60)
        .populate('senderId', SENDER_FIELDS)
        .lean(),
    ]);

    const links = [];
    const seen = new Set();
    const docs = [];
    for (const message of texts) {
      if (message.type === 'document' && message.mediaUrl) {
        docs.push({
          _id: message._id,
          name: message.mediaName || 'Document',
          mediaUrl: message.mediaUrl,
          createdAt: message.createdAt,
          senderName: message.senderId?.name || 'Member',
        });
      }
      const matches = String(message.text || '').match(URL_RE) || [];
      for (const url of matches) {
        const clean = url.replace(/[.,;:!?)\]]+$/, '');
        if (seen.has(clean) || links.length >= 30) continue;
        seen.add(clean);
        links.push({
          url: clean,
          text: String(message.text || '').slice(0, 120),
          senderName: message.senderId?.name || 'Member',
          createdAt: message.createdAt,
        });
      }
    }

    const serialized = await serializeRoom(room);
    const state = await ChatMemberState.findOne({ userId: req.user.id, roomId: room._id }).lean();
    if (state) {
      serialized.state = {
        hidden: state.hidden,
        favorite: state.favorite,
        listTag: state.listTag || '',
        disappearHours: state.disappearHours || 0,
      };
    }
    res.json({ room: serialized, members, media, docs, links, starred });
  } catch (error) {
    next(error);
  }
});

// Legacy organization-channel endpoints, kept so older clients continue to work.
router.get('/', async (req, res, next) => {
  try {
    const room = await ensureOrganizationRoom();
    res.json({ messages: await loadMessages(room._id, req.query.after, req.user.id) });
  } catch (error) {
    next(error);
  }
});

router.post('/', chatUpload.single('file'), async (req, res, next) => {
  try {
    const room = await ensureOrganizationRoom();
    const message = await buildMessage(req, room._id);
    res.status(201).json({ message });
  } catch (error) {
    discardUpload(req);
    next(error);
  }
});

export default router;
