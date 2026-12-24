import { Fragment, useCallback, useEffect, useRef, useState } from 'react';
import {
  Archive,
  BarChart3,
  CalendarDays,
  Camera,
  Check,
  ChevronLeft,
  ChevronUp,
  Download,
  Eraser,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  Forward,
  Image as ImageIcon,
  Info,
  Link2,
  ListChecks,
  ListPlus,
  LogOut,
  MapPin,
  Maximize,
  Megaphone,
  MessageCircle,
  Mic,
  Minimize2,
  MoreVertical,
  MonitorUp,
  Music,
  Paperclip,
  Pin,
  Plus,
  ScreenShare,
  Search,
  Send,
  Settings,
  Smile,
  Star,
  TimerOff,
  Trash2,
  User,
  UserPlus,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { api } from '../api';
import { Alert, Avatar, PageHeader, inputClass } from '../components/ui';
import ChatInfoDrawer from '../components/ChatInfoDrawer';
import { useAuth } from '../context/AuthContext';
import {
  AudioModal,
  CameraModal,
  ContactModal,
  EventModal,
  GroupModal,
  LocationModal,
  NewChatModal,
  PollModal,
  StickerModal,
} from '../components/chat/ChatModals';
import {
  DOCUMENT_ACCEPT,
  DOCUMENT_EXTENSIONS,
  MAX_CHAT_FILE_BYTES,
  ROLE_TONE,
  dayKey,
  dayLabel,
  fileKind,
  formatBytes,
  formatDateTime,
  locationMapLink,
  messageStamp,
  roleLabel,
  shortStamp,
} from '../lib/chat';

const URL_PART_RE = /((?:https?:\/\/|www\.)[^\s]+)/gi;
const ICE_SERVERS = {
  iceServers: [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }],
};
const EXACT_URL_RE = /^(?:https?:\/\/|www\.)\S+$/i;
const URL_START_RE = /^(?:https?:\/\/|www\.)/i;

const normalizeUrl = (value) => (/^https?:\/\//i.test(value) ? value : `https://${value}`);

const mergeMessages = (current, incoming) => {
  const map = new Map(current.map((message) => [message._id, message]));
  incoming.forEach((message) => map.set(message._id, message));
  return [...map.values()].sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
};

const DISAPPEAR_LABELS = { 0: 'Off', 24: '24h', 168: '7d', 720: '30d' };
const disappearHint = (room) => DISAPPEAR_LABELS[room?.state?.disappearHours || 0] || 'Off';

function MenuItem({ icon: Icon, label, hint, danger, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex w-full items-center gap-2.5 px-3.5 py-2.5 text-left text-xs font-semibold transition hover:bg-slate-50 ${
        danger ? 'text-rose-600' : 'text-slate-700'
      }`}
    >
      <Icon size={15} className={danger ? 'text-rose-500' : 'text-slate-400'} />
      <span className="flex-1">{label}</span>
      {hint && <span className="text-[10px] text-slate-400">{hint}</span>}
    </button>
  );
}

const matchesUser = (user, needle) =>
  [user.name, user.email, user.employeeId, user.employeeCode, user.designation, user.department, user.role]
    .filter(Boolean)
    .join(' ')
    .toLowerCase()
    .includes(needle);

function TextWithLinks({ text, mine }) {
  const linkClass = mine
    ? 'text-teal-100 underline decoration-teal-300 underline-offset-2'
    : 'text-teal-700 underline decoration-teal-300 underline-offset-2';
  const trimmed = String(text || '').trim();
  if (EXACT_URL_RE.test(trimmed)) {
    const href = normalizeUrl(trimmed);
    let host = trimmed;
    try {
      host = new URL(href).hostname;
    } catch {
      host = trimmed;
    }
    return (
      <a
        href={href}
        target="_blank"
        rel="noreferrer"
        className={`mt-1 flex items-center gap-2 rounded-xl border px-3 py-2 transition ${
          mine
            ? 'border-white/25 bg-white/10 text-white hover:bg-white/15'
            : 'border-teal-200 bg-teal-50/60 text-teal-800 hover:bg-teal-50'
        }`}
      >
        <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg ${mine ? 'bg-white/15' : 'bg-white'}`}>
          <Link2 size={15} />
        </span>
        <span className="min-w-0">
          <span className="block truncate text-sm font-semibold">{host}</span>
          <span className={`block truncate text-[11px] ${mine ? 'text-teal-100' : 'text-teal-600'}`}>{trimmed}</span>
        </span>
      </a>
    );
  }
  const parts = String(text || '').split(URL_PART_RE);
  return (
    <p className="whitespace-pre-wrap break-words">
      {parts.map((part, index) =>
        URL_START_RE.test(part) ? (
          <a key={index} href={normalizeUrl(part)} target="_blank" rel="noreferrer" className={linkClass}>
            {part}
          </a>
        ) : (
          <span key={index}>{part}</span>
        ),
      )}
    </p>
  );
}

function PollCard({ message, userId, onVote, voting }) {
  const poll = message.poll || { question: '', options: [] };
  const options = poll.options || [];
  const totalVotes = options.reduce((sum, option) => sum + (option.votes?.length || 0), 0);
  const myId = String(userId || '');

  return (
    <div className="min-w-[250px] max-w-sm rounded-xl bg-white p-3 text-slate-800 shadow-sm">
      <div className="flex items-start gap-2">
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-teal-50 text-teal-700">
          <BarChart3 size={16} />
        </span>
        <div className="min-w-0">
          <p className="text-[10px] font-bold uppercase tracking-wide text-teal-700">Poll</p>
          <p className="mt-0.5 text-sm font-semibold text-slate-900">{poll.question}</p>
        </div>
      </div>
      <div className="mt-3 space-y-2">
        {options.map((option, index) => {
          const votes = option.votes || [];
          const count = votes.length;
          const percent = totalVotes ? Math.round((count / totalVotes) * 100) : 0;
          const mineVote = votes.some((vote) => String(vote?._id || vote) === myId);
          return (
            <button
              key={index}
              type="button"
              disabled={voting}
              onClick={() => onVote(message, index)}
              className={`relative w-full overflow-hidden rounded-lg border px-3 py-2 text-left text-xs transition disabled:opacity-70 ${
                mineVote ? 'border-teal-600 ring-1 ring-teal-600/20' : 'border-slate-200 hover:border-teal-300'
              }`}
              title={mineVote ? 'Tap to remove your vote' : 'Tap to vote'}
            >
              <span className="absolute inset-y-0 left-0 bg-teal-50" style={{ width: `${percent}%` }} />
              <span className="relative flex items-center justify-between gap-2">
                <span className={`flex min-w-0 items-center gap-1.5 font-medium ${mineVote ? 'text-teal-800' : 'text-slate-700'}`}>
                  {mineVote && <Check size={13} strokeWidth={3} className="shrink-0 text-teal-700" />}
                  <span className="truncate">{option.text}</span>
                </span>
                <span className="shrink-0 tabular-nums text-[10px] font-semibold text-slate-500">
                  {count} · {percent}%
                </span>
              </span>
            </button>
          );
        })}
      </div>
      <p className="mt-2 text-[10px] text-slate-400">
        {totalVotes === 0
          ? 'No votes yet — tap an option to vote'
          : `${totalVotes} vote${totalVotes === 1 ? '' : 's'} · tap to vote or change`}
      </p>
    </div>
  );
}

function MessageContent({ message, mine, userId, onVote, voting, onOpenDirect }) {
  const caption = message.text ? (
    <div className={message.type === 'text' ? '' : 'mt-1.5'}>
      <TextWithLinks text={message.text} mine={mine} />
    </div>
  ) : null;

  if (message.type === 'text') return caption;

  if (message.type === 'image' && message.mediaUrl) {
    return (
      <div>
        <a href={message.mediaUrl} target="_blank" rel="noreferrer" className="block">
          <img
            src={message.mediaUrl}
            alt={message.mediaName || 'Shared photo'}
            loading="lazy"
            className="max-h-72 w-auto max-w-full rounded-xl object-contain"
          />
        </a>
        {caption}
      </div>
    );
  }

  if (message.type === 'video' && message.mediaUrl) {
    return (
      <div>
        <video
          src={message.mediaUrl}
          controls
          preload="metadata"
          className="max-h-72 w-full max-w-sm rounded-xl bg-black"
        />
        {caption}
      </div>
    );
  }

  if (message.type === 'audio' && message.mediaUrl) {
    const isVoice = /voice-note/i.test(message.mediaName || '');
    return (
      <div>
        <div className="flex items-center gap-2">
          <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-full ${mine ? 'bg-white/15 text-white' : 'bg-amber-50 text-amber-700'}`}>
            <Music size={16} />
          </span>
          <div className="min-w-0">
            <audio src={message.mediaUrl} controls className="h-9 w-60 max-w-full" />
            <p className={`mt-0.5 truncate text-[10px] ${mine ? 'text-teal-100' : 'text-slate-400'}`}>
              {isVoice ? 'Voice note' : message.mediaName || 'Audio clip'}
            </p>
          </div>
        </div>
        {caption}
      </div>
    );
  }

  if (message.type === 'document' && message.mediaUrl) {
    const name = message.mediaName || 'Document';
    const extension = /\.([a-z0-9]+)$/i.exec(name)?.[1]?.toUpperCase() || 'FILE';
    const isSheet = /\.(xls|xlsx|csv)$/i.test(name) || /spreadsheet|excel|csv/i.test(message.mediaMime || '');
    const DocIcon = isSheet ? FileSpreadsheet : FileText;
    return (
      <div className="mt-0.5 w-full min-w-[230px]">
        <a
          href={message.mediaUrl}
          target="_blank"
          rel="noreferrer"
          className={`flex items-center gap-3 rounded-xl border p-2.5 transition ${
            mine ? 'border-white/25 bg-white/10 hover:bg-white/15' : 'border-slate-200 bg-slate-50 hover:bg-slate-100'
          }`}
        >
          <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${mine ? 'bg-white/15 text-white' : 'bg-violet-50 text-violet-700'}`}>
            <DocIcon size={19} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-semibold">{name}</span>
            <span className={`mt-0.5 block text-[10px] ${mine ? 'text-teal-100' : 'text-slate-400'}`}>
              {extension} · {formatBytes(message.mediaSize)} · tap to download
            </span>
          </span>
          <Download size={16} className={mine ? 'text-teal-100' : 'text-slate-400'} />
        </a>
        {caption}
      </div>
    );
  }

  if (message.type === 'location') {
    const location = message.location || {};
    const latitude = Number(location.latitude);
    const longitude = Number(location.longitude);
    const hasCoords =
      location.latitude != null &&
      location.longitude != null &&
      Number.isFinite(latitude) &&
      Number.isFinite(longitude);
    const mapLink = hasCoords ? locationMapLink(location) : '';
    return (
      <div
        className={`mt-0.5 w-full min-w-[240px] max-w-sm overflow-hidden rounded-xl border ${
          mine ? 'border-white/25 bg-white/10' : 'border-emerald-200 bg-emerald-50/60'
        }`}
      >
        <div className="flex items-start gap-3 p-3">
          <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${mine ? 'bg-white/15 text-white' : 'bg-emerald-600 text-white'}`}>
            <MapPin size={19} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[10px] font-bold uppercase tracking-wide opacity-75">Shared location</p>
            <p className="mt-0.5 text-sm font-semibold">{location.label || location.address || 'Location'}</p>
            {location.label && location.address && <p className="mt-0.5 text-xs opacity-80">{location.address}</p>}
            {hasCoords && (
              <p className={`mt-1 font-mono text-[10px] ${mine ? 'text-teal-100' : 'text-slate-500'}`}>
                {latitude.toFixed(5)}, {longitude.toFixed(5)}
              </p>
            )}
          </div>
        </div>
        {mapLink && (
          <a
            href={mapLink}
            target="_blank"
            rel="noreferrer"
            className={`flex items-center justify-between gap-2 border-t px-3 py-2 text-xs font-semibold transition ${
              mine
                ? 'border-white/20 bg-white/5 text-white hover:bg-white/10'
                : 'border-emerald-100 bg-white text-emerald-700 hover:bg-emerald-50'
            }`}
          >
            <span className="inline-flex items-center gap-1.5">
              <MapPin size={13} /> Open in maps
            </span>
            <span className="inline-flex items-center gap-1 text-[10px] font-normal opacity-75">
              OpenStreetMap <ExternalLink size={11} />
            </span>
          </a>
        )}
      </div>
    );
  }

  if (message.type === 'contact') {
    const contact = message.contact || {};
    return (
      <div
        className={`mt-0.5 w-full min-w-[240px] max-w-sm rounded-xl border p-3 ${
          mine ? 'border-white/25 bg-white/10' : 'border-indigo-100 bg-indigo-50/50'
        }`}
      >
        <div className="flex items-center gap-3">
          <Avatar name={contact.name} src={contact.profilePhoto} size="h-10 w-10" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold">{contact.name || 'Colleague'}</p>
            <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
              <span
                className={`rounded-full px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide ring-1 ring-inset ${
                  ROLE_TONE[contact.role] || ROLE_TONE.employee
                }`}
              >
                {roleLabel(contact.role)}
              </span>
              <span className="truncate text-[10px] opacity-75">
                {[contact.designation, contact.department].filter(Boolean).join(' · ')}
              </span>
            </div>
          </div>
        </div>
        <div className="mt-2 space-y-0.5 text-[11px] opacity-90">
          {contact.employeeId && <p>ID {contact.employeeId}</p>}
          {contact.email && <p className="truncate">{contact.email}</p>}
          {contact.phone && <p>{contact.phone}</p>}
        </div>
        {contact.userId && (
          <button
            type="button"
            onClick={() => onOpenDirect(contact.userId)}
            className={`mt-2 inline-flex w-full items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              mine ? 'bg-white text-teal-800 hover:bg-teal-50' : 'bg-indigo-600 text-white hover:bg-indigo-700'
            }`}
          >
            <MessageCircle size={13} /> Message {contact.name?.split(' ')[0] || ''}
          </button>
        )}
      </div>
    );
  }

  if (message.type === 'poll') {
    return <PollCard message={message} userId={userId} onVote={onVote} voting={voting} />;
  }

  if (message.type === 'event') {
    const event = message.event || {};
    return (
      <div className="mt-0.5 w-full min-w-[250px] max-w-sm overflow-hidden rounded-xl bg-white text-slate-800 shadow-sm">
        <div className="flex items-start gap-3 border-b border-orange-100 bg-orange-50/70 p-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-orange-500 text-white">
            <CalendarDays size={19} />
          </span>
          <div className="min-w-0">
            <p className="text-[10px] font-bold uppercase tracking-wide text-orange-700">Event</p>
            <p className="mt-0.5 text-sm font-semibold text-slate-900">{event.title}</p>
            <p className="mt-0.5 text-xs font-medium text-orange-800">{formatDateTime(event.startsAt)}</p>
          </div>
        </div>
        {(event.location || event.details) && (
          <div className="space-y-1 p-3 text-xs text-slate-600">
            {event.location && (
              <p className="flex items-start gap-1.5">
                <MapPin size={13} className="mt-0.5 shrink-0 text-slate-400" />
                <span>{event.location}</span>
              </p>
            )}
            {event.details && <p className="whitespace-pre-wrap">{event.details}</p>}
          </div>
        )}
      </div>
    );
  }

  return caption;
}

export default function ChatPage() {
  const { user } = useAuth();
  const [rooms, setRooms] = useState([]);
  const [users, setUsers] = useState([]);
  const [activeId, setActiveId] = useState('');
  const [messages, setMessages] = useState([]);
  const [loadingRooms, setLoadingRooms] = useState(true);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [error, setError] = useState('');
  const [composerError, setComposerError] = useState('');
  const [text, setText] = useState('');
  const [pending, setPending] = useState(null);
  const [pendingPreview, setPendingPreview] = useState('');
  const [sending, setSending] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [modal, setModal] = useState(null);
  const [roomSearch, setRoomSearch] = useState('');
  const [votingId, setVotingId] = useState('');
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState(() => new Set());
  const [deletingMessages, setDeletingMessages] = useState(false);
  const [confirmAction, setConfirmAction] = useState(null);
  const [headerMenuOpen, setHeaderMenuOpen] = useState(false);
  const [infoOpen, setInfoOpen] = useState(false);
  const [infoData, setInfoData] = useState(null);
  const [infoLoading, setInfoLoading] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [forwardIds, setForwardIds] = useState(null);
  const [forwardTargets, setForwardTargets] = useState([]);
  const [forwardQuery, setForwardQuery] = useState('');
  const [forwarding, setForwarding] = useState(false);
  const [disappearOpen, setDisappearOpen] = useState(false);
  const [listOpen, setListOpen] = useState(false);
  const [customListTag, setCustomListTag] = useState('');
  const [roomBusy, setRoomBusy] = useState(false);
  const [mobileList, setMobileList] = useState(false);
  const [shareStream, setShareStream] = useState(null);
  const [shareMinimized, setShareMinimized] = useState(false);
  const [shareError, setShareError] = useState('');
  const [shareRequest, setShareRequest] = useState(null);
  const [pendingShares, setPendingShares] = useState([]);
  const [activeShares, setActiveShares] = useState(null);
  const [viewing, setViewing] = useState(null);
  const [viewMuted, setViewMuted] = useState(true);

  const menuRef = useRef(null);
  const headerMenuRef = useRef(null);
  const docInputRef = useRef(null);
  const mediaInputRef = useRef(null);
  const messagesBoxRef = useRef(null);
  const prevCountRef = useRef(0);
  const shareVideoRef = useRef(null);
  const shareStageRef = useRef(null);
  const shareStreamRef = useRef(null);
  const shareRequestRef = useRef(null);
  const viewerVideoRef = useRef(null);
  const viewerStageRef = useRef(null);
  const presenterPeersRef = useRef(new Map());
  const viewerPcRef = useRef(null);
  const signalCursorRef = useRef('');
  const seenSignalsRef = useRef(new Set());
  const activeIdRef = useRef('');

  activeIdRef.current = activeId;

  function setShareRequestSync(request) {
    shareRequestRef.current = request;
    setShareRequest(request);
  }

  const loadUsers = useCallback(async () => {
    try {
      const data = await api('/chat/users');
      setUsers(data.users || []);
    } catch {
      // Directory refreshes are best-effort; chat still works with cached data.
    }
  }, []);

  const upsertRoom = useCallback((room) => {
    setRooms((prev) =>
      prev.some((entry) => entry._id === room._id)
        ? prev.map((entry) =>
            entry._id === room._id
              ? { ...room, state: room.state || entry.state }
              : entry,
          )
        : [...prev, room],
    );
  }, []);

  const loadRooms = useCallback(async ({ silent = false } = {}) => {
    try {
      const data = await api('/chat/rooms');
      const list = data.rooms || [];
      setRooms(list);
      setActiveId((current) => {
        if (current && list.some((room) => room._id === current)) return current;
        return list.find((room) => room.type === 'organization')?._id || list[0]?._id || '';
      });
      if (!silent) setError('');
    } catch (err) {
      if (!silent) setError(err.message);
    } finally {
      if (!silent) setLoadingRooms(false);
    }
  }, []);

  useEffect(() => {
    loadRooms();
    loadUsers();
  }, [loadRooms, loadUsers]);

  useEffect(() => {
    const timer = setInterval(() => loadRooms({ silent: true }), 8000);
    return () => clearInterval(timer);
  }, [loadRooms]);

  useEffect(() => {
    if (!activeId) {
      setMessages([]);
      return undefined;
    }
    let cancelled = false;
    let timer;
    let lastSync = '';
    let pollCount = 0;
    setMessages([]);
    setLoadingMessages(true);
    setComposerError('');
    setSelectMode(false);
    setSelectedIds(new Set());
    setConfirmAction(null);
    setInfoOpen(false);
    setInfoData(null);
    setSearchOpen(false);
    setSearchQuery('');
    setForwardIds(null);
    setForwardQuery('');
    setDisappearOpen(false);
    setListOpen(false);

    async function fetchMessages() {
      try {
        pollCount += 1;
        const fullSync = pollCount % 5 === 1;
        const suffix = !fullSync && lastSync ? `?after=${encodeURIComponent(lastSync)}` : '';
        const data = await api(`/chat/rooms/${activeId}/messages${suffix}`);
        if (cancelled) return;
        const incoming = data.messages || [];
        if (fullSync) {
          setMessages(incoming);
          const liveIds = new Set(incoming.map((message) => String(message._id)));
          setSelectedIds((prev) => {
            const next = new Set([...prev].filter((id) => liveIds.has(String(id))));
            return next.size === prev.size ? prev : next;
          });
        } else if (incoming.length) {
          const latest = incoming.reduce(
            (max, message) => Math.max(max, new Date(message.updatedAt || message.createdAt).getTime()),
            0,
          );
          if (latest && (!lastSync || latest > new Date(lastSync).getTime())) {
            lastSync = new Date(latest).toISOString();
          }
          setMessages((prev) => mergeMessages(prev, incoming));
        }
        setError('');
      } catch (err) {
        if (!cancelled && !lastSync) setError(err.message);
      } finally {
        if (!cancelled) {
          setLoadingMessages(false);
          timer = setTimeout(fetchMessages, 3500);
        }
      }
    }

    fetchMessages();
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [activeId]);

  useEffect(() => {
    prevCountRef.current = 0;
  }, [activeId]);

  useEffect(() => {
    const box = messagesBoxRef.current;
    if (!box) return;
    const grew = messages.length > prevCountRef.current;
    prevCountRef.current = messages.length;
    if (!grew) return;
    const last = messages[messages.length - 1];
    const mine = last && String(last.senderId?._id) === String(user?._id);
    const nearBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 180;
    if (mine || nearBottom) box.scrollTop = box.scrollHeight;
  }, [messages, user?._id]);

  useEffect(() => {
    if (!pending?.file || !pending.file.type.startsWith('image/')) {
      setPendingPreview('');
      return undefined;
    }
    const url = URL.createObjectURL(pending.file);
    setPendingPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [pending]);

  useEffect(() => {
    if (!headerMenuOpen) return undefined;
    function onPointerDown(event) {
      if (headerMenuRef.current && !headerMenuRef.current.contains(event.target)) {
        setHeaderMenuOpen(false);
      }
    }
    function onKeyDown(event) {
      if (event.key === 'Escape') setHeaderMenuOpen(false);
    }
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [headerMenuOpen]);

  useEffect(() => {
    if (!menuOpen) return undefined;
    function onPointerDown(event) {
      if (menuRef.current && !menuRef.current.contains(event.target)) setMenuOpen(false);
    }
    function onKeyDown(event) {
      if (event.key === 'Escape') setMenuOpen(false);
    }
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [menuOpen]);

  const activeRoom = rooms.find((room) => room._id === activeId) || null;
  const pinnedMessages = messages.filter((message) => message.pinned && message.type !== 'notice');
  const searchNeedle = searchQuery.trim().toLowerCase();
  const visibleMessages = searchNeedle
    ? messages.filter((message) =>
        [message.text, message.mediaName, message.sticker, message.poll?.question, message.event?.title]
          .filter(Boolean)
          .join(' ')
          .toLowerCase()
          .includes(searchNeedle),
      )
    : messages;

  const confirmCopy = {
    delete: {
      title: 'Delete selected messages?',
      body: `This permanently deletes ${selectedIds.size} selected message${selectedIds.size === 1 ? '' : 's'} for all members.`,
      confirm: 'Delete',
    },
    clear: {
      title: 'Clear this chat?',
      body: 'This permanently removes every message in this conversation for all members. The chat itself stays active.',
      confirm: 'Clear chat',
    },
    close: {
      title: 'Close chat?',
      body: 'This hides the conversation from your chat list. It will reappear when a new message arrives.',
      confirm: 'Close chat',
    },
    deleteChat: {
      title: 'Delete chat?',
      body:
        activeRoom?.type === 'group'
          ? 'This removes the chat from your list. Messages stay for other members.'
          : 'This permanently deletes all messages in this chat and removes it from your list.',
      confirm: 'Delete chat',
    },
    exitGroup: {
      title: 'Exit group?',
      body: 'You will leave this group and stop receiving its messages. An admin can add you back later.',
      confirm: 'Exit group',
    },
  }[confirmAction] || { title: '', body: '', confirm: 'Confirm' };

  async function runConfirmAction() {
    if (confirmAction === 'delete') return deleteSelectedMessages();
    if (confirmAction === 'clear') return clearRoomMessages();
    if (confirmAction === 'close') {
      setDeletingMessages(true);
      try {
        await hideActiveRoom();
        setConfirmAction(null);
      } catch (err) {
        setError(err.message);
      } finally {
        setDeletingMessages(false);
      }
      return;
    }
    if (confirmAction === 'deleteChat') {
      setDeletingMessages(true);
      try {
        await deleteActiveChat();
        setConfirmAction(null);
      } catch (err) {
        setError(err.message);
      } finally {
        setDeletingMessages(false);
      }
      return;
    }
    if (confirmAction === 'exitGroup') {
      setDeletingMessages(true);
      try {
        await exitActiveGroup();
        setConfirmAction(null);
      } catch (err) {
        setError(err.message);
      } finally {
        setDeletingMessages(false);
      }
    }
  }

  function peerOf(room) {
    if (!room || room.type !== 'direct') return null;
    return (room.members || []).find((member) => String(member._id) !== String(user?._id)) || null;
  }

  function roomTitle(room) {
    if (!room) return '';
    if (room.type === 'organization') return room.name || 'Organization';
    if (room.type === 'direct') return peerOf(room)?.name || 'Direct chat';
    return room.name || 'Group chat';
  }

  function roomSubtitle(room) {
    if (!room) return '';
    if (room.type === 'organization') return 'Company-wide channel · everyone at KP Industries';
    if (room.type === 'direct') {
      const peer = peerOf(room);
      return (
        [peer?.role ? roleLabel(peer.role) : '', peer?.designation, peer?.employeeId ? `ID ${peer.employeeId}` : '']
          .filter(Boolean)
          .join(' · ') || 'Private conversation'
      );
    }
    const members = room.members || [];
    const names = members
      .slice(0, 3)
      .map((member) => (String(member._id) === String(user?._id) ? 'You' : member.name))
      .join(', ');
    return `${members.length} member${members.length === 1 ? '' : 's'}${
      names ? ` · ${names}${members.length > 3 ? ` +${members.length - 3} more` : ''}` : ''
    }`;
  }

  function roomPreview(room) {
    const last = room.lastMessage;
    if (!last?.preview) {
      if (room.type === 'organization') return 'Company-wide channel';
      if (room.type === 'group') return `${room.members?.length || 0} members · start the conversation`;
      return 'Start a private conversation';
    }
    const prefix =
      room.type === 'direct'
        ? ''
        : `${last.senderName === user?.name ? 'You' : last.senderName}: `;
    return `${prefix}${last.preview}`;
  }

  function roomIcon(room) {
    if (room.type === 'organization') {
      return (
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-teal-700 text-white">
          <Megaphone size={18} />
        </span>
      );
    }
    if (room.type === 'group') {
      return (
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-indigo-600 text-white">
          <Users size={18} />
        </span>
      );
    }
    const peer = peerOf(room);
    return <Avatar name={peer?.name || 'Chat'} src={peer?.profilePhoto} size="h-10 w-10" />;
  }

  function selectRoom(id) {
    if (id !== activeId) {
      setActiveId(id);
      setText('');
      clearPending();
      setComposerError('');
    }
    setMobileList(false);
    setMenuOpen(false);
  }

  function clearPending() {
    setPending(null);
    setPendingPreview('');
  }

  function openModal(next) {
    setMenuOpen(false);
    loadUsers();
    setModal(next);
  }

  async function postMessage(body) {
    const data = await api(`/chat/rooms/${activeId}/messages`, { method: 'POST', body });
    setMessages((prev) => mergeMessages(prev, [data.message]));
    loadRooms({ silent: true });
    return data.message;
  }

  function postShareNotice(text) {
    const roomId = activeIdRef.current;
    if (!roomId) return;
    api(`/chat/rooms/${roomId}/messages`, { method: 'POST', body: { type: 'notice', text } })
      .then((data) => {
        setMessages((prev) => mergeMessages(prev, [data.message]));
        loadRooms({ silent: true });
      })
      .catch(() => {});
  }

  function closeShareRequest() {
    const request = shareRequestRef.current;
    if (request?._id) {
      api(`/chat/screen-share/${request._id}/stop`, { method: 'POST' }).catch(() => {});
    }
    setShareRequestSync(null);
  }

  function stopShare(notify = true) {
    const stream = shareStreamRef.current;
    shareStreamRef.current = null;
    setShareStream(null);
    setShareMinimized(false);
    closeAllPresenterPeers();
    stream?.getTracks().forEach((track) => track.stop());
    closeShareRequest();
    if (notify) postShareNotice('🖥️ Stopped screen sharing');
  }

  async function captureAndShare() {
    setShareError('');
    if (shareStreamRef.current) return;
    if (!navigator.mediaDevices?.getDisplayMedia) {
      setShareError('Screen sharing is not supported in this browser.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true });
      shareStreamRef.current = stream;
      setShareStream(stream);
      setShareMinimized(false);
      const [videoTrack] = stream.getVideoTracks();
      videoTrack?.addEventListener('ended', () => stopShare(true));
      const request = shareRequestRef.current;
      if (request?._id && request.status === 'approved') {
        api(`/chat/screen-share/${request._id}/activate`, {
          method: 'POST',
          body: { roomId: activeIdRef.current || undefined },
        })
          .then((data) => setShareRequestSync(data.request))
          .catch(() => {});
      }
      postShareNotice('🖥️ Started screen sharing in this channel');
    } catch (err) {
      if (err?.name === 'NotAllowedError') {
        setShareError('Screen sharing permission was denied. Please allow screen capture and try again.');
      } else {
        setShareError(err?.message || 'Could not start screen sharing.');
      }
    }
  }

  async function requestShare() {
    setShareError('');
    const open = shareRequestRef.current;
    if (open && ['pending', 'approved', 'active'].includes(open.status)) {
      if ((open.status === 'approved' || open.status === 'active') && !shareStreamRef.current) {
        captureAndShare();
      }
      return;
    }
    try {
      const data = await api('/chat/screen-share', {
        method: 'POST',
        body: { roomId: activeId || undefined },
      });
      setShareRequestSync(data.request);
      if (data.request.status === 'approved' || data.request.status === 'active') {
        captureAndShare();
      } else {
        postShareNotice(`🖥️ ${user?.name || 'A teammate'} requested screen sharing — awaiting admin approval`);
      }
    } catch (err) {
      setShareError(err.message || 'Could not send screen share request.');
    }
  }

  async function startAdminShare() {
    setShareError('');
    try {
      const data = await api('/chat/screen-share', {
        method: 'POST',
        body: { roomId: activeId || undefined },
      });
      let request = data.request;
      if (request.status === 'pending') {
        const approved = await api(`/chat/screen-share/${request._id}/approve`, { method: 'POST' });
        request = approved.request;
      }
      setShareRequestSync(request);
      captureAndShare();
    } catch (err) {
      setShareError(err.message || 'Could not start screen sharing.');
    }
  }

  function handleShareClick() {
    if (shareStreamRef.current) {
      stopShare(true);
      return;
    }
    if (user?.role === 'admin') {
      startAdminShare();
    } else {
      requestShare();
    }
  }

  async function decideShare(requestId, decision) {
    try {
      await api(`/chat/screen-share/${requestId}/${decision}`, { method: 'POST' });
      loadPendingShares();
    } catch (err) {
      setShareError(err.message);
    }
  }

  async function revokeShare(requestId) {
    try {
      await api(`/chat/screen-share/${requestId}/stop`, { method: 'POST' });
      loadPendingShares();
    } catch (err) {
      setShareError(err.message);
    }
  }

  function loadPendingShares() {
    if (user?.role !== 'admin') return;
    api('/chat/screen-share/pending')
      .then((data) => setPendingShares(data.requests || []))
      .catch(() => {});
  }

  async function refreshMyShareRequest() {
    try {
      const data = await api('/chat/screen-share/mine');
      const request = data.request;
      const previousStatus = shareRequestRef.current?.status;
      if (!request || request.status === 'ended') {
        if (shareStreamRef.current) stopShare(true);
        setShareRequestSync(null);
        return;
      }
      setShareRequestSync(request);
      if (request.status === 'rejected' && previousStatus !== 'rejected') {
        setShareError('Your screen share request was rejected by an admin.');
      } else if (request.status === 'revoked') {
        if (shareStreamRef.current) {
          stopShare(true);
          setShareError('Screen sharing was stopped by an admin.');
        }
        setShareRequestSync(null);
      }
    } catch {
      // Polling is best-effort.
    }
  }

  // ---- WebRTC screen-share engine (MongoDB-backed signaling) ----

  function sendShareSignal(sessionId, type, to, payload = null) {
    api(`/chat/screen-share/${sessionId}/signal`, {
      method: 'POST',
      body: { type, to, payload },
    }).catch(() => {});
  }

  function loadActiveShares() {
    api('/chat/screen-share/active')
      .then((data) => setActiveShares(data.sessions || []))
      .catch(() => {});
  }

  function mySessionIsActive(sessionId) {
    const request = shareRequestRef.current;
    return Boolean(request && String(request._id) === String(sessionId) && request.status === 'active');
  }

  function ensurePresenterPeer(viewerId) {
    const key = String(viewerId);
    const existing = presenterPeersRef.current.get(key);
    if (existing) return existing;
    const pc = new RTCPeerConnection(ICE_SERVERS);
    const stream = shareStreamRef.current;
    stream?.getTracks().forEach((track) => pc.addTrack(track, stream));
    pc.onicecandidate = (event) => {
      const request = shareRequestRef.current;
      if (event.candidate && request?.status === 'active') {
        sendShareSignal(request._id, 'ice', key, event.candidate.toJSON());
      }
    };
    pc.onconnectionstatechange = () => {
      if (['failed', 'closed'].includes(pc.connectionState)) closePresenterPeer(key, false);
    };
    presenterPeersRef.current.set(key, pc);
    return pc;
  }

  async function handlePeerJoin(sessionId, viewerId) {
    if (!mySessionIsActive(sessionId) || !shareStreamRef.current || !viewerId) return;
    try {
      const pc = ensurePresenterPeer(viewerId);
      if (pc.signalingState === 'stable' && !pc.localDescription) {
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        sendShareSignal(sessionId, 'offer', String(viewerId), { type: offer.type, sdp: offer.sdp });
      }
    } catch {
      // Negotiation errors are non-fatal; the viewer can rejoin.
    }
  }

  function closePresenterPeer(viewerId, notify = true) {
    const key = String(viewerId);
    const pc = presenterPeersRef.current.get(key);
    if (!pc) return;
    presenterPeersRef.current.delete(key);
    try {
      pc.close();
    } catch {}
    if (notify && shareRequestRef.current?.status === 'active') {
      sendShareSignal(shareRequestRef.current._id, 'peer-left', key, null);
    }
  }

  function closeAllPresenterPeers() {
    [...presenterPeersRef.current.keys()].forEach((viewerId) => closePresenterPeer(viewerId, false));
  }

  async function startViewing(session) {
    if (viewerPcRef.current) return;
    try {
      const pc = new RTCPeerConnection(ICE_SERVERS);
      viewerPcRef.current = { sessionId: String(session._id), pc, session };
      pc.ontrack = (event) => {
        const stream = event.streams?.[0];
        if (stream) {
          setViewing((current) =>
            current && String(current.session?._id) === String(session._id)
              ? { ...current, stream, status: 'live' }
              : current,
          );
        }
      };
      pc.onicecandidate = (event) => {
        if (event.candidate) {
          sendShareSignal(session._id, 'ice', 'presenter', event.candidate.toJSON());
        }
      };
      pc.onconnectionstatechange = () => {
        if (['failed', 'closed'].includes(pc.connectionState)) teardownViewing();
      };
      setViewing({ session, stream: null, status: 'connecting' });
      setViewMuted(true);
      sendShareSignal(session._id, 'peer-join', 'presenter', null);
    } catch (err) {
      setShareError(err?.message || 'Could not connect to the screen share.');
    }
  }

  async function handleViewerOffer(signal) {
    const viewer = viewerPcRef.current;
    if (!viewer || String(viewer.sessionId) !== String(signal.sessionId) || !signal.payload) return;
    try {
      await viewer.pc.setRemoteDescription(new RTCSessionDescription(signal.payload));
      const answer = await viewer.pc.createAnswer();
      await viewer.pc.setLocalDescription(answer);
      sendShareSignal(signal.sessionId, 'answer', 'presenter', { type: answer.type, sdp: answer.sdp });
    } catch {
      // Ignore malformed offers.
    }
  }

  function teardownViewing() {
    const viewer = viewerPcRef.current;
    viewerPcRef.current = null;
    if (viewer?.sessionId) {
      sendShareSignal(viewer.sessionId, 'peer-left', 'presenter', null);
    }
    try {
      viewer?.pc?.close();
    } catch {}
    setViewing(null);
    setViewMuted(true);
  }

  function handleShareSignal(signal) {
    const signalId = String(signal._id || '');
    if (signalId) {
      if (seenSignalsRef.current.has(signalId)) return;
      if (seenSignalsRef.current.size > 1000) seenSignalsRef.current.clear();
      seenSignalsRef.current.add(signalId);
    }
    const fromId = signal.fromUserId?._id || signal.fromUserId;
    switch (signal.type) {
      case 'peer-join':
        handlePeerJoin(signal.sessionId, fromId);
        break;
      case 'offer':
        handleViewerOffer(signal);
        break;
      case 'answer': {
        const pc = presenterPeersRef.current.get(String(fromId));
        if (pc && signal.payload) {
          pc.setRemoteDescription(new RTCSessionDescription(signal.payload)).catch(() => {});
        }
        break;
      }
      case 'ice': {
        const payload = signal.payload;
        if (!payload) break;
        const viewer = viewerPcRef.current;
        if (
          viewer &&
          String(viewer.sessionId) === String(signal.sessionId) &&
          String(signal.toUserId) === String(user?._id)
        ) {
          viewer.pc.addIceCandidate(new RTCIceCandidate(payload)).catch(() => {});
          break;
        }
        const pc = presenterPeersRef.current.get(String(fromId));
        if (pc && mySessionIsActive(signal.sessionId)) {
          pc.addIceCandidate(new RTCIceCandidate(payload)).catch(() => {});
        }
        break;
      }
      case 'peer-left':
        if (mySessionIsActive(signal.sessionId)) closePresenterPeer(fromId, false);
        break;
      case 'stop':
        if (viewerPcRef.current && String(viewerPcRef.current.sessionId) === String(signal.sessionId)) {
          teardownViewing();
        }
        if (mySessionIsActive(signal.sessionId)) {
          closeAllPresenterPeers();
          stopShare(true);
        }
        break;
      default:
        break;
    }
  }

  async function pollShareSignals() {
    try {
      const cursor = signalCursorRef.current
        ? `?after=${encodeURIComponent(signalCursorRef.current)}`
        : '';
      const data = await api(`/chat/screen-share/signals${cursor}`);
      const signals = data.signals || [];
      signals.forEach(handleShareSignal);
      if (signals.length) {
        signalCursorRef.current = signals[signals.length - 1].createdAt;
      } else if (!signalCursorRef.current) {
        signalCursorRef.current = new Date().toISOString();
      }
    } catch {
      // Signaling poll is best-effort.
    }
  }

  function toggleViewerFullscreen() {
    const stage = viewerStageRef.current;
    if (!stage) return;
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    } else {
      stage.requestFullscreen?.().catch(() => setShareError('Fullscreen is not available here.'));
    }
  }

  useEffect(() => {
    const timer = setInterval(() => {
      refreshMyShareRequest();
      loadPendingShares();
      loadActiveShares();
      pollShareSignals();
    }, 2500);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.role]);

  useEffect(() => {
    refreshMyShareRequest();
    loadPendingShares();
    loadActiveShares();
    pollShareSignals();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (viewerVideoRef.current && viewing?.stream) {
      viewerVideoRef.current.srcObject = viewing.stream;
      viewerVideoRef.current.muted = viewMuted;
    }
  }, [viewing?.stream, viewMuted]);

  // If the session disappears from the active list (stop/revoke/network), close the viewer stage.
  useEffect(() => {
    if (!viewing || activeShares === null) return;
    const stillActive = activeShares.some((session) => String(session._id) === String(viewing.session?._id));
    if (!stillActive) teardownViewing();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeShares]);

  function toggleShareFullscreen() {
    const stage = shareStageRef.current;
    if (!stage) return;
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    } else {
      stage.requestFullscreen?.().catch(() => setShareError('Fullscreen is not available here.'));
    }
  }

  useEffect(() => {
    if (shareVideoRef.current && shareStream) {
      shareVideoRef.current.srcObject = shareStream;
    }
  }, [shareStream, shareMinimized]);

  useEffect(
    () => () => {
      teardownViewing();
      stopShare(false);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  async function sendStructured(payload) {
    if (!activeId) throw new Error('Choose a conversation first');
    return postMessage(payload);
  }

  async function sendFromModal(payload) {
    await sendStructured(payload);
    setModal(null);
  }

  async function startDirect(personOrId) {
    const targetId = typeof personOrId === 'string' ? personOrId : personOrId?._id;
    if (!targetId) return;
    const data = await api('/chat/direct', { method: 'POST', body: { userId: targetId } });
    upsertRoom(data.room);
    setActiveId(data.room._id);
    setText('');
    clearPending();
    setMobileList(false);
    setModal(null);
    loadRooms({ silent: true });
  }

  async function openDirectFromCard(userId) {
    try {
      await startDirect(userId);
    } catch (err) {
      setError(err.message);
    }
  }

  async function createGroup(payload) {
    const data = await api('/chat/rooms', { method: 'POST', body: payload });
    upsertRoom(data.room);
    setActiveId(data.room._id);
    setText('');
    clearPending();
    setMobileList(false);
    setModal(null);
    loadRooms({ silent: true });
  }

  async function saveGroup(payload) {
    if (!modal?.room?._id) return;
    const data = await api(`/chat/rooms/${modal.room._id}`, { method: 'PATCH', body: payload });
    upsertRoom(data.room);
    setActiveId(data.room._id);
    setModal(null);
    loadRooms({ silent: true });
  }

  function pickAttachment(event, expectedKind) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (file.size > MAX_CHAT_FILE_BYTES) {
      setComposerError('Attachment exceeds the 25MB limit');
      return;
    }
    let kind = expectedKind === 'media' ? fileKind(file) : expectedKind || fileKind(file);
    if (kind === 'document') {
      const extension = `.${String(file.name).split('.').pop() || ''}`.toLowerCase();
      if (!DOCUMENT_EXTENSIONS.includes(extension) || fileKind(file) !== 'document') {
        setComposerError('Choose a PDF, DOC, DOCX, XLS, XLSX, TXT or CSV document');
        return;
      }
    }
    if (expectedKind === 'media' && !['image', 'video'].includes(kind)) {
      setComposerError('Choose an image or video file');
      return;
    }
    setPending({ file, kind });
    setComposerError('');
    setMenuOpen(false);
  }

  function attachFromModal(file, kind) {
    if (!file) return;
    if (file.size > MAX_CHAT_FILE_BYTES) {
      setComposerError('Attachment exceeds the 25MB limit');
      return;
    }
    setPending({ file, kind });
    setComposerError('');
    setModal(null);
    setMenuOpen(false);
  }

  async function submitMessage(event) {
    event.preventDefault();
    if (sending || !activeId) return;
    const clean = text.trim();
    if (!clean && !pending) return;
    setSending(true);
    setComposerError('');
    try {
      if (pending) {
        const formData = new FormData();
        if (clean) formData.append('text', clean);
        formData.append('type', pending.kind);
        formData.append('file', pending.file, pending.file.name);
        const data = await api(`/chat/rooms/${activeId}/messages`, { method: 'POST', formData });
        setMessages((prev) => mergeMessages(prev, [data.message]));
        loadRooms({ silent: true });
      } else {
        await postMessage({ type: 'text', text: clean });
      }
      setText('');
      clearPending();
      setMenuOpen(false);
    } catch (err) {
      setComposerError(err.message);
    } finally {
      setSending(false);
    }
  }

  function onComposerKeyDown(event) {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      submitMessage(event);
    }
  }

  function toggleSelectMode() {
    setSelectMode((mode) => {
      if (mode) setSelectedIds(new Set());
      return !mode;
    });
  }

  function toggleMessageSelected(id) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function deleteSelectedMessages() {
    const ids = [...selectedIds];
    if (!ids.length || !activeId || deletingMessages) return;
    setDeletingMessages(true);
    try {
      await api(`/chat/rooms/${activeId}/messages`, {
        method: 'DELETE',
        body: { messageIds: ids },
      });
      setMessages((prev) => prev.filter((message) => !ids.includes(message._id)));
      setSelectedIds(new Set());
      setSelectMode(false);
      setConfirmAction(null);
      loadRooms({ silent: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setDeletingMessages(false);
    }
  }

  async function clearRoomMessages() {
    if (!activeId || deletingMessages) return;
    setDeletingMessages(true);
    try {
      await api(`/chat/rooms/${activeId}/messages`, { method: 'DELETE', body: { all: true } });
      setMessages([]);
      setSelectedIds(new Set());
      setSelectMode(false);
      setConfirmAction(null);
      loadRooms({ silent: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setDeletingMessages(false);
    }
  }

  // ---- Favorites, pins, forward, info drawer, room state ----

  function patchMessage(patch) {
    setMessages((prev) => prev.map((m) => (m._id === patch._id ? { ...m, ...patch } : m)));
  }

  async function toggleMessageFavorite(message) {
    try {
      const data = await api(`/chat/messages/${message._id}/favorite`, {
        method: 'PATCH',
        body: { favorite: !message.favorite },
      });
      patchMessage(data.message);
      if (infoOpen) openInfo();
    } catch (err) {
      setError(err.message);
    }
  }

  async function toggleMessagePin(message) {
    try {
      const data = await api(`/chat/messages/${message._id}/pin`, {
        method: 'PATCH',
        body: { pin: !message.pinned },
      });
      patchMessage(data.message);
    } catch (err) {
      setError(err.message);
    }
  }

  async function openInfo() {
    if (!activeId) return;
    setInfoOpen(true);
    setInfoLoading(true);
    try {
      const data = await api(`/chat/rooms/${activeId}/info`);
      setInfoData(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setInfoLoading(false);
    }
  }

  function patchRoomState(state) {
    setRooms((prev) =>
      prev.map((room) =>
        room._id === activeId ? { ...room, state: { ...(room.state || {}), ...state } } : room,
      ),
    );
    setInfoData((prev) =>
      prev?.room?._id === activeId && prev.room
        ? { ...prev, room: { ...prev.room, state: { ...(prev.room.state || {}), ...state } } }
        : prev,
    );
  }

  async function updateRoomState(patch) {
    const data = await api(`/chat/rooms/${activeId}/state`, { method: 'PUT', body: patch });
    patchRoomState(data.state);
    return data.state;
  }

  async function toggleRoomFavorite() {
    setRoomBusy(true);
    try {
      await updateRoomState({ favorite: !(activeRoom?.state?.favorite) });
    } catch (err) {
      setError(err.message);
    } finally {
      setRoomBusy(false);
    }
  }

  async function setRoomList(tag) {
    setRoomBusy(true);
    try {
      await updateRoomState({ listTag: tag });
      setListOpen(false);
      setCustomListTag('');
    } catch (err) {
      setError(err.message);
    } finally {
      setRoomBusy(false);
    }
  }

  async function setDisappearHours(hours) {
    setRoomBusy(true);
    try {
      await updateRoomState({ disappearHours: hours });
      setDisappearOpen(false);
    } catch (err) {
      setError(err.message);
    } finally {
      setRoomBusy(false);
    }
  }

  function closeChat() {
    setHeaderMenuOpen(false);
    setConfirmAction('close');
  }

  async function hideActiveRoom() {
    await api(`/chat/rooms/${activeId}/state`, { method: 'PUT', body: { hidden: true } });
    setRooms((prev) => prev.filter((room) => room._id !== activeId));
    setActiveId('');
    setInfoOpen(false);
    loadRooms({ silent: true });
  }

  async function deleteActiveChat() {
    if (activeRoom?.type !== 'group') {
      await api(`/chat/rooms/${activeId}/messages`, { method: 'DELETE', body: { all: true } });
    }
    await hideActiveRoom();
  }

  async function exitActiveGroup() {
    await api(`/chat/rooms/${activeId}/exit`, { method: 'POST' });
    setRooms((prev) => prev.filter((room) => room._id !== activeId));
    setActiveId('');
    setInfoOpen(false);
    loadRooms({ silent: true });
  }

  async function updateGroupMembers(ids) {
    const data = await api(`/chat/rooms/${activeId}`, { method: 'PATCH', body: { memberIds: ids } });
    upsertRoom(data.room);
    openInfo();
    loadRooms({ silent: true });
  }

  async function exportChat() {
    setRoomBusy(true);
    try {
      const data = await api(`/chat/rooms/${activeId}/messages`);
      const lines = (data.messages || []).map((message) => {
        const sender = message.senderId?.name || 'Member';
        const stamp = new Date(message.createdAt).toLocaleString();
        let body = message.text || '';
        if (message.type !== 'text' && !body) {
          body = `[${message.type}${message.mediaName ? `: ${message.mediaName}` : ''}]`;
        }
        if (message.mediaUrl && message.type !== 'text') body += `\n${message.mediaUrl}`;
        return `[${stamp}] ${sender}: ${body}`;
      });
      const blob = new Blob([`KP Industries chat export\nConversation: ${activeRoom ? roomTitle(activeRoom) : activeId}\n\n${lines.join('\n')}\n`], {
        type: 'text/plain;charset=utf-8',
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `kp-chat-${(roomTitle(activeRoom) || 'export').replace(/[^\w-]+/g, '_')}.txt`;
      link.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err.message);
    } finally {
      setRoomBusy(false);
    }
  }

  function openForward(ids) {
    setForwardIds(ids);
    setForwardTargets([]);
    setForwardQuery('');
  }

  function toggleForwardTarget(key) {
    setForwardTargets((prev) =>
      prev.includes(key) ? prev.filter((item) => item !== key) : [...prev, key],
    );
  }

  async function sendForward() {
    if (!forwardTargets.length || !forwardIds?.length || forwarding) return;
    setForwarding(true);
    try {
      const roomIds = forwardTargets.filter((key) => key.startsWith('room:')).map((key) => key.slice(5));
      const userIds = forwardTargets.filter((key) => key.startsWith('user:')).map((key) => key.slice(5));
      const data = await api('/chat/messages/forward', {
        method: 'POST',
        body: { messageIds: forwardIds, roomIds, userIds },
      });
      const targetRoomIds = new Set((data.roomIds || []).map(String));
      if (targetRoomIds.has(String(activeId))) {
        setMessages((prev) => mergeMessages(prev, data.messages || []));
      }
      setForwardIds(null);
      setForwardTargets([]);
      loadRooms({ silent: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setForwarding(false);
    }
  }

  async function bulkStarSelected() {
    const ids = [...selectedIds];
    const messagesToStar = messages.filter((m) => ids.includes(m._id) && !m.favorite);
    if (!messagesToStar.length) return;
    setDeletingMessages(true);
    try {
      await Promise.all(
        messagesToStar.map((m) =>
          api(`/chat/messages/${m._id}/favorite`, { method: 'PATCH', body: { favorite: true } })
        )
      );
      const starred = new Set(messagesToStar.map((m) => m._id));
      setMessages((prev) => prev.map((m) => (starred.has(m._id) ? { ...m, favorite: true } : m)));
      setSelectedIds(new Set());
      setSelectMode(false);
    } catch (err) {
      setError(err.message);
    } finally {
      setDeletingMessages(false);
    }
  }

  function bulkForwardSelected() {
    openForward([...selectedIds]);
  }

  async function votePoll(message, optionIndex) {
    if (votingId) return;
    setVotingId(message._id);
    setComposerError('');
    try {
      const data = await api(`/chat/messages/${message._id}/vote`, {
        method: 'POST',
        body: { optionIndex },
      });
      setMessages((prev) => mergeMessages(prev, [data.message]));
      loadRooms({ silent: true });
    } catch (err) {
      setComposerError(err.message);
    } finally {
      setVotingId('');
    }
  }

  const attachmentOptions = [
    {
      key: 'document',
      label: 'Document',
      icon: FileText,
      tone: 'bg-violet-100 text-violet-700',
      action: () => {
        setMenuOpen(false);
        docInputRef.current?.click();
      },
    },
    {
      key: 'media',
      label: 'Photos & videos',
      icon: ImageIcon,
      tone: 'bg-sky-100 text-sky-700',
      action: () => {
        setMenuOpen(false);
        mediaInputRef.current?.click();
      },
    },
    { key: 'camera', label: 'Camera', icon: Camera, tone: 'bg-rose-100 text-rose-700', action: () => openModal({ type: 'camera' }) },
    { key: 'audio', label: 'Audio', icon: Music, tone: 'bg-amber-100 text-amber-700', action: () => openModal({ type: 'audio', initialMode: 'record' }) },
    { key: 'location', label: 'Location', icon: MapPin, tone: 'bg-emerald-100 text-emerald-700', action: () => openModal({ type: 'location' }) },
    { key: 'contact', label: 'Contact', icon: User, tone: 'bg-indigo-100 text-indigo-700', action: () => openModal({ type: 'contact' }) },
    { key: 'poll', label: 'Poll', icon: BarChart3, tone: 'bg-teal-100 text-teal-700', action: () => openModal({ type: 'poll' }) },
    { key: 'event', label: 'Event', icon: CalendarDays, tone: 'bg-orange-100 text-orange-700', action: () => openModal({ type: 'event' }) },
    { key: 'sticker', label: 'Sticker', icon: Smile, tone: 'bg-pink-100 text-pink-700', action: () => openModal({ type: 'sticker' }) },
  ];

  const searchValue = roomSearch.trim().toLowerCase();
  const shareStageRequest =
    shareRequest && ['pending', 'approved'].includes(shareRequest.status) ? shareRequest : null;
  const visibleShares = (activeShares || []).filter((session) => {
    if (String(session.requesterId?._id) === String(user?._id)) return false;
    const roomId = session.roomId ? String(session.roomId) : '';
    return !roomId || roomId === String(activeRoom?._id);
  });
  const filteredRooms = rooms.filter((room) => {
    if (!searchValue) return true;
    const peer = peerOf(room);
    return (
      [room.name, peer?.name, peer?.designation, peer?.employeeId, room.lastMessage?.preview]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(searchValue)
    );
  });
  const matchingPeople = searchValue
    ? users.filter((person) => matchesUser(person, searchValue)).slice(0, 6)
    : [];

  let lastDayKey = '';

  return (
    <div>
      <PageHeader
        eyebrow="Workspace"
        title="Chat"
        subtitle="Company-wide channel, private 1-to-1 chats and group conversations — share documents, photos, videos, voice notes, locations, contacts, polls, events and stickers."
      />

      {error && (
        <div className="mb-3">
          <Alert>{error}</Alert>
        </div>
      )}

      {user?.role === 'admin' && pendingShares.length > 0 && (
        <div className="mb-3 space-y-2">
          {pendingShares.map((request) => {
            const requester = request.requesterId;
            const requesterName = requester?.name || 'A teammate';
            return (
              <div
                key={request._id}
                className="flex flex-wrap items-center gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3"
              >
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-amber-100 text-amber-700">
                  <ScreenShare size={17} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-amber-900">
                    {request.status === 'pending'
                      ? `${requesterName} is requesting screen share approval`
                      : `${requesterName} is sharing their screen`}
                  </p>
                  <p className="text-xs text-amber-700">
                    {[requester?.role ? roleLabel(requester.role) : '', requester?.designation]
                      .filter(Boolean)
                      .join(' · ') || 'Workspace chat'}
                  </p>
                </div>
                {request.status === 'pending' ? (
                  <div className="flex shrink-0 gap-2">
                    <button
                      type="button"
                      onClick={() => decideShare(request._id, 'approve')}
                      className="rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-800"
                    >
                      Approve
                    </button>
                    <button
                      type="button"
                      onClick={() => decideShare(request._id, 'reject')}
                      className="rounded-lg border border-rose-200 bg-white px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                    >
                      Reject
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => revokeShare(request._id)}
                    className="shrink-0 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-500"
                  >
                    Stop sharing
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="grid h-[calc(100vh-15.5rem)] min-h-[560px] md:grid-cols-[320px_1fr]">
          <aside
            className={`${mobileList ? 'flex' : 'hidden'} min-h-0 flex-col border-b border-slate-200 bg-white md:flex md:border-b-0 md:border-r`}
          >
            <div className="space-y-3 border-b border-slate-100 p-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-semibold text-slate-900">Chats</p>
                  <p className="text-[11px] text-slate-400">Organization, direct &amp; groups</p>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => openModal({ type: 'newChat' })}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2 py-1.5 text-[11px] font-semibold text-slate-600 hover:bg-slate-50"
                    title="Start a private chat"
                  >
                    <UserPlus size={13} /> New chat
                  </button>
                  {['admin', 'manager'].includes(user?.role) && (
                    <button
                      type="button"
                      onClick={() => openModal({ type: 'group' })}
                      className="inline-flex items-center gap-1 rounded-lg bg-teal-700 px-2 py-1.5 text-[11px] font-semibold text-white hover:bg-teal-800"
                      title="Create a group chat"
                    >
                      <Plus size={13} /> Group
                    </button>
                  )}
                </div>
              </div>
              <div className="relative">
                <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  value={roomSearch}
                  onChange={(event) => setRoomSearch(event.target.value)}
                  placeholder="Search chats or people…"
                  className={`${inputClass} py-2 pl-9 text-xs`}
                />
              </div>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto p-2">
              {loadingRooms ? (
                <div className="grid h-40 place-items-center">
                  <div className="h-7 w-7 animate-spin rounded-full border-2 border-slate-200 border-t-teal-700" />
                </div>
              ) : (
                <>
                  {filteredRooms.map((room) => (
                    <button
                      key={room._id}
                      type="button"
                      onClick={() => selectRoom(room._id)}
                      className={`mb-0.5 flex w-full items-center gap-3 rounded-xl px-2.5 py-2.5 text-left transition ${
                        activeId === room._id
                          ? 'bg-teal-50 ring-1 ring-teal-600/15'
                          : 'hover:bg-slate-50'
                      }`}
                    >
                      {roomIcon(room)}
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center justify-between gap-2">
                          <span
                            className={`truncate text-sm font-semibold ${
                              activeId === room._id ? 'text-teal-900' : 'text-slate-800'
                            }`}
                          >
                            {roomTitle(room)}
                          </span>
                          {room.lastMessage?.createdAt && (
                            <span className="shrink-0 text-[10px] text-slate-400">
                              {shortStamp(room.lastMessage.createdAt)}
                            </span>
                          )}
                        </span>
                        <span className="mt-0.5 block truncate text-[11px] text-slate-500">
                          {roomPreview(room)}
                        </span>
                      </span>
                    </button>
                  ))}

                  {!filteredRooms.length && !(searchValue && matchingPeople.length) && (
                    <p className="px-3 py-8 text-center text-xs text-slate-400">
                      {searchValue ? `No conversations match “${roomSearch.trim()}”.` : 'No conversations yet.'}
                    </p>
                  )}

                  {searchValue && matchingPeople.length > 0 && (
                    <div className="mt-3 border-t border-slate-100 pt-2">
                      <p className="px-2 pb-1 text-[10px] font-bold uppercase tracking-[0.12em] text-slate-400">
                        People
                      </p>
                      {matchingPeople.map((person) => (
                        <button
                          key={person._id}
                          type="button"
                          onClick={() => startDirect(person).catch((err) => setError(err.message))}
                          className="flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left hover:bg-slate-50"
                        >
                          <Avatar name={person.name} src={person.profilePhoto} size="h-8 w-8" />
                          <span className="min-w-0 flex-1">
                            <span className="flex items-center gap-1.5">
                              <span className="truncate text-xs font-semibold text-slate-800">{person.name}</span>
                              <span
                                className={`rounded-full px-1.5 py-0.5 text-[8px] font-bold uppercase tracking-wide ring-1 ring-inset ${
                                  ROLE_TONE[person.role] || ROLE_TONE.employee
                                }`}
                              >
                                {roleLabel(person.role)}
                              </span>
                            </span>
                            <span className="mt-0.5 block truncate text-[10px] text-slate-400">
                              {[person.designation, person.employeeId ? `ID ${person.employeeId}` : '']
                                .filter(Boolean)
                                .join(' · ')}
                            </span>
                          </span>
                          <MessageCircle size={14} className="shrink-0 text-slate-400" />
                        </button>
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>
          </aside>

          <section className={`${mobileList ? 'hidden' : 'flex'} relative min-h-0 min-w-0 flex-col md:flex`}>
            {activeRoom ? (
              <>
                <header className="flex items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <button
                      type="button"
                      className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 md:hidden"
                      onClick={() => setMobileList(true)}
                      aria-label="Back to chats"
                    >
                      <ChevronLeft size={20} />
                    </button>
                    {roomIcon(activeRoom)}
                    <button
                      type="button"
                      onClick={openInfo}
                      className="min-w-0 rounded-lg px-1 py-0.5 text-left hover:bg-slate-100"
                      title="View chat info"
                    >
                      <p className="truncate text-sm font-semibold text-slate-900">{roomTitle(activeRoom)}</p>
                      <p className="truncate text-xs text-slate-500">{roomSubtitle(activeRoom)}</p>
                    </button>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <span className="hidden items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 sm:inline-flex">
                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" /> Live · auto-refresh
                    </span>
                    <button
                      type="button"
                      onClick={() => setSearchOpen((open) => !open)}
                      className={`grid h-9 w-9 place-items-center rounded-xl border transition ${
                        searchOpen
                          ? 'border-teal-500 bg-teal-50 text-teal-700'
                          : 'border-slate-200 text-slate-500 hover:bg-slate-50'
                      }`}
                      title="Search in chat"
                      aria-label="Search in chat"
                    >
                      <Search size={15} />
                    </button>
                    <button
                      type="button"
                      onClick={handleShareClick}
                      className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-2 text-xs font-semibold transition ${
                        shareStream
                          ? 'border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100'
                          : shareRequest && ['pending', 'approved'].includes(shareRequest.status)
                            ? 'border-amber-200 bg-amber-50 text-amber-700 hover:bg-amber-100'
                            : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                      }`}
                      title={
                        shareStream
                          ? 'Stop screen sharing'
                          : shareRequest?.status === 'pending'
                            ? 'Screen share request pending admin approval'
                            : 'Share your screen with this chat (admin approval required)'
                      }
                    >
                      <ScreenShare size={14} />
                      <span className="hidden sm:inline">
                        {shareStream
                          ? 'Stop sharing'
                          : shareRequest?.status === 'pending'
                            ? 'Awaiting approval'
                            : shareRequest?.status === 'approved'
                              ? 'Start sharing'
                              : 'Share Screen'}
                      </span>
                    </button>
                    <div className="relative" ref={headerMenuRef}>
                      <button
                        type="button"
                        onClick={() => setHeaderMenuOpen((open) => !open)}
                        className={`grid h-9 w-9 place-items-center rounded-xl border transition ${
                          headerMenuOpen || selectMode
                            ? 'border-teal-500 bg-teal-50 text-teal-700'
                            : 'border-slate-200 text-slate-500 hover:bg-slate-50'
                        }`}
                        title="Chat options"
                        aria-label="Chat options"
                        aria-expanded={headerMenuOpen}
                      >
                        <MoreVertical size={17} />
                      </button>
                      {headerMenuOpen && (
                        <div className="absolute right-0 top-full z-30 mt-2 max-h-[70vh] w-60 overflow-y-auto rounded-2xl border border-slate-200 bg-white py-1.5 shadow-2xl">
                          <MenuItem
                            icon={Info}
                            label={activeRoom.type === 'group' ? 'Group info' : 'Contact info'}
                            onClick={() => { setHeaderMenuOpen(false); openInfo(); }}
                          />
                          <MenuItem
                            icon={Search}
                            label="Search"
                            onClick={() => { setHeaderMenuOpen(false); setSearchOpen(true); }}
                          />
                          <MenuItem
                            icon={ListChecks}
                            label={selectMode ? 'Done selecting' : 'Select messages'}
                            onClick={() => { toggleSelectMode(); setHeaderMenuOpen(false); }}
                          />
                          <MenuItem
                            icon={TimerOff}
                            label="Disappearing messages"
                            hint={disappearHint(activeRoom)}
                            onClick={() => { setHeaderMenuOpen(false); setDisappearOpen(true); }}
                          />
                          <MenuItem
                            icon={Star}
                            label={activeRoom.state?.favorite ? 'Remove from favourites' : 'Add to favourites'}
                            onClick={() => { setHeaderMenuOpen(false); toggleRoomFavorite(); }}
                          />
                          <MenuItem
                            icon={ListPlus}
                            label="Add to list"
                            hint={activeRoom.state?.listTag || undefined}
                            onClick={() => { setHeaderMenuOpen(false); setListOpen(true); }}
                          />
                          <MenuItem
                            icon={Download}
                            label="Export chat"
                            onClick={() => { setHeaderMenuOpen(false); exportChat(); }}
                          />
                          {activeRoom.type === 'group' && (
                            <MenuItem
                              icon={Settings}
                              label="Manage group"
                              onClick={() => { setHeaderMenuOpen(false); openModal({ type: 'group', room: activeRoom }); }}
                            />
                          )}
                          <div className="my-1 border-t border-slate-100" />
                          <MenuItem
                            icon={Archive}
                            label="Close chat"
                            onClick={closeChat}
                          />
                          <MenuItem
                            icon={Trash2}
                            label="Clear chat"
                            danger
                            onClick={() => { setHeaderMenuOpen(false); setConfirmAction('clear'); }}
                          />
                          <MenuItem
                            icon={Eraser}
                            label="Delete chat"
                            danger
                            onClick={() => { setHeaderMenuOpen(false); setConfirmAction('deleteChat'); }}
                          />
                          {activeRoom.type === 'group' && (
                            <MenuItem
                              icon={LogOut}
                              label="Exit group"
                              danger
                              onClick={() => { setHeaderMenuOpen(false); setConfirmAction('exitGroup'); }}
                            />
                          )}
                        </div>
                      )}
                    </div>
                    {activeRoom.type === 'group' && (
                      <button
                        type="button"
                        onClick={() => openModal({ type: 'group', room: activeRoom })}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-2.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                        title="Rename group or manage members"
                      >
                        <Settings size={14} /> <span className="hidden sm:inline">Manage group</span>
                      </button>
                    )}
                  </div>
                </header>

                {searchOpen && (
                  <div className="flex items-center gap-2 border-b border-slate-200 bg-white px-4 py-2">
                    <Search size={15} className="shrink-0 text-slate-400" />
                    <input
                      autoFocus
                      className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-slate-400"
                      placeholder="Search in this chat…"
                      value={searchQuery}
                      onChange={(event) => setSearchQuery(event.target.value)}
                    />
                    {searchQuery && (
                      <span className="text-[11px] font-semibold text-slate-400">
                        {visibleMessages.length} result{visibleMessages.length === 1 ? '' : 's'}
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => { setSearchOpen(false); setSearchQuery(''); }}
                      className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                      aria-label="Close search"
                    >
                      <X size={15} />
                    </button>
                  </div>
                )}

                {pinnedMessages.length > 0 && !searchOpen && (
                  <button
                    type="button"
                    onClick={() => {
                      const first = pinnedMessages[pinnedMessages.length - 1];
                      document.getElementById(`msg-${first._id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                    }}
                    className="flex w-full items-center gap-2 border-b border-amber-200 bg-amber-50 px-4 py-2 text-left hover:bg-amber-100/70"
                  >
                    <Pin size={13} className="shrink-0 text-amber-600" fill="currentColor" />
                    <div className="min-w-0 flex-1">
                      <p className="text-[10px] font-bold uppercase tracking-wide text-amber-700">
                        {pinnedMessages.length} pinned message{pinnedMessages.length === 1 ? '' : 's'}
                      </p>
                      <p className="truncate text-xs text-slate-600">
                        {pinnedMessages[pinnedMessages.length - 1].text ||
                          pinnedMessages[pinnedMessages.length - 1].senderId?.name ||
                          'Pinned message'}
                      </p>
                    </div>
                  </button>
                )}

                {visibleShares.map((session) => {
                  const presenter = session.requesterId;
                  const presenterName = presenter?.name || 'A teammate';
                  const viewingThis = viewing && String(viewing.session?._id) === String(session._id);
                  if (viewingThis) {
                    return (
                      <div key={session._id} ref={viewerStageRef} className="border-b border-slate-800 bg-slate-900">
                        <div className="p-3">
                          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                            <div className="flex min-w-0 items-center gap-2">
                              <span className="relative flex h-2.5 w-2.5 shrink-0">
                                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-rose-400 opacity-75" />
                                <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-rose-500" />
                              </span>
                              <p className="truncate text-xs font-semibold text-white">
                                Live Screen Share from {presenterName}
                              </p>
                              <span
                                className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                  viewing.stream ? 'bg-emerald-500/20 text-emerald-300' : 'bg-amber-500/20 text-amber-300'
                                }`}
                              >
                                {viewing.stream ? 'Live' : 'Connecting…'}
                              </span>
                            </div>
                            <div className="flex shrink-0 items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => setViewMuted((muted) => !muted)}
                                className="grid h-7 w-7 place-items-center rounded-lg text-slate-300 hover:bg-white/10"
                                title={viewMuted ? 'Unmute' : 'Mute'}
                                aria-label={viewMuted ? 'Unmute' : 'Mute'}
                              >
                                {viewMuted ? <VolumeX size={14} /> : <Volume2 size={14} />}
                              </button>
                              <button
                                type="button"
                                onClick={toggleViewerFullscreen}
                                className="grid h-7 w-7 place-items-center rounded-lg text-slate-300 hover:bg-white/10"
                                title="Toggle fullscreen"
                                aria-label="Toggle fullscreen"
                              >
                                <Maximize size={14} />
                              </button>
                              <button
                                type="button"
                                onClick={teardownViewing}
                                className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-rose-500"
                              >
                                <X size={13} /> Stop viewing
                              </button>
                            </div>
                          </div>
                          <div className="relative">
                            <video
                              ref={viewerVideoRef}
                              autoPlay
                              playsInline
                              muted={viewMuted}
                              className="max-h-80 w-full rounded-xl bg-black object-contain"
                            />
                            {!viewing.stream && (
                              <div className="absolute inset-0 grid place-items-center rounded-xl">
                                <div className="flex items-center gap-2 rounded-full bg-black/60 px-4 py-2 text-xs font-medium text-white">
                                  <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white/40 border-t-white" />
                                  Connecting to {presenterName}'s screen…
                                </div>
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  }
                  return (
                    <div
                      key={session._id}
                      className="flex flex-wrap items-center gap-3 border-b border-teal-800/40 bg-teal-50/80 px-4 py-2.5"
                    >
                      <span className="relative flex h-2.5 w-2.5 shrink-0">
                        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-rose-400 opacity-75" />
                        <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-rose-500" />
                      </span>
                      <MonitorUp size={16} className="shrink-0 text-teal-700" />
                      <p className="min-w-0 flex-1 truncate text-xs font-medium text-teal-900">
                        <span className="font-semibold">{presenterName}</span> is sharing their screen
                        {presenter?.role ? ` · ${roleLabel(presenter.role)}` : ''}
                      </p>
                      <button
                        type="button"
                        onClick={() => startViewing(session)}
                        className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-800"
                      >
                        <ScreenShare size={13} /> View Screen
                      </button>
                    </div>
                  );
                })}

                {(shareStream || shareStageRequest) && (
                  <div ref={shareStageRef} className="border-b border-slate-800 bg-slate-900">
                    {shareError && (
                      <div className="px-3 pt-2">
                        <Alert>{shareError}</Alert>
                      </div>
                    )}
                    {!shareStream ? (
                      <div className="flex items-center gap-2 px-3 py-2.5 text-xs">
                        <span className="relative flex h-2 w-2">
                          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-amber-400 opacity-75" />
                          <span className="relative inline-flex h-2 w-2 rounded-full bg-amber-500" />
                        </span>
                        <ScreenShare size={14} className="text-amber-300" />
                        <p className="min-w-0 flex-1 truncate font-medium text-slate-200">
                          {shareRequest?.status === 'approved'
                            ? 'Approved by admin — ready to share'
                            : 'Waiting for Admin approval to share screen…'}
                        </p>
                        {shareRequest?.status === 'approved' && (
                          <button
                            type="button"
                            onClick={captureAndShare}
                            className="shrink-0 rounded-lg bg-teal-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-teal-500"
                          >
                            Start sharing
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={closeShareRequest}
                          className="shrink-0 rounded-lg px-2 py-1 text-[11px] font-semibold text-slate-300 hover:bg-white/10"
                        >
                          Cancel request
                        </button>
                      </div>
                    ) : shareMinimized ? (
                      <button
                        type="button"
                        onClick={() => setShareMinimized(false)}
                        className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs font-medium text-slate-200 hover:bg-slate-800"
                      >
                        <span className="relative flex h-2 w-2">
                          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-rose-400 opacity-75" />
                          <span className="relative inline-flex h-2 w-2 rounded-full bg-rose-500" />
                        </span>
                        <ScreenShare size={14} className="text-teal-300" />
                        <span className="truncate">
                          {user?.name || 'You'} is sharing their screen — click to expand
                        </span>
                        <ChevronUp size={14} className="ml-auto shrink-0 text-slate-400" />
                      </button>
                    ) : (
                      <div className="p-3">
                        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                          <div className="flex min-w-0 items-center gap-2">
                            <span className="relative flex h-2.5 w-2.5 shrink-0">
                              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-rose-400 opacity-75" />
                              <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-rose-500" />
                            </span>
                            <p className="truncate text-xs font-semibold text-white">
                              Live screen share · {user?.name || 'You'} presenting
                            </p>
                            <span className="hidden rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-medium text-slate-300 sm:inline">
                              {roomTitle(activeRoom)}
                            </span>
                          </div>
                          <div className="flex shrink-0 items-center gap-1.5">
                            <button
                              type="button"
                              onClick={toggleShareFullscreen}
                              className="grid h-7 w-7 place-items-center rounded-lg text-slate-300 hover:bg-white/10"
                              title="Toggle fullscreen"
                              aria-label="Toggle fullscreen"
                            >
                              <Maximize size={14} />
                            </button>
                            <button
                              type="button"
                              onClick={() => setShareMinimized(true)}
                              className="grid h-7 w-7 place-items-center rounded-lg text-slate-300 hover:bg-white/10"
                              title="Minimize stage"
                              aria-label="Minimize stage"
                            >
                              <Minimize2 size={14} />
                            </button>
                            <button
                              type="button"
                              onClick={() => stopShare(true)}
                              className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-rose-500"
                            >
                              <ScreenShare size={13} /> Stop Sharing
                            </button>
                          </div>
                        </div>
                        <video
                          ref={shareVideoRef}
                          autoPlay
                          playsInline
                          muted
                          className="max-h-72 w-full rounded-xl bg-black object-contain"
                        />
                      </div>
                    )}
                  </div>
                )}

                <div
                  ref={messagesBoxRef}
                  className="flex-1 overflow-y-auto bg-[#f4f8f8] px-3 py-4 sm:px-5"
                  style={{
                    backgroundImage: 'radial-gradient(rgba(15, 118, 110, 0.08) 1px, transparent 1px)',
                    backgroundSize: '18px 18px',
                  }}
                >
                  {loadingMessages && messages.length === 0 && (
                    <div className="grid h-full place-items-center">
                      <div className="h-8 w-8 animate-spin rounded-full border-2 border-slate-200 border-t-teal-700" />
                    </div>
                  )}

                  {!loadingMessages && messages.length === 0 && (
                    <div className="grid h-full place-items-center text-center">
                      <div className="max-w-xs">
                        <MessageCircle size={28} className="mx-auto text-slate-300" />
                        <p className="mt-2 text-sm font-medium text-slate-600">
                          {activeRoom.type === 'organization'
                            ? 'No messages in the organization channel yet'
                            : activeRoom.type === 'direct'
                              ? 'No messages yet'
                              : 'No messages in this group yet'}
                        </p>
                        <p className="mt-1 text-xs text-slate-400">
                          {activeRoom.type === 'organization'
                            ? 'Say hello to everyone at KP Industries.'
                            : activeRoom.type === 'direct'
                              ? 'This is the start of your private conversation.'
                              : 'Share an update to get the group started.'}
                        </p>
                      </div>
                    </div>
                  )}

                  <div className="space-y-3">
                    {visibleMessages.map((message) => {
                      const sender = message.senderId;
                      const mine = String(sender?._id) === String(user?._id);
                      const key = dayKey(message.createdAt);
                      const showDay = key !== lastDayKey;
                      lastDayKey = key;
                      const isSticker = message.type === 'sticker';
                      const isNotice = message.type === 'notice';
                      if (isNotice) {
                        return (
                          <Fragment key={message._id}>
                            {showDay && (
                              <div className="flex justify-center py-1">
                                <span className="rounded-full bg-white/90 px-3 py-1 text-[10px] font-semibold uppercase tracking-wide text-slate-500 shadow-sm">
                                  {dayLabel(message.createdAt)}
                                </span>
                              </div>
                            )}
                            <div
                              className={`flex items-center justify-center gap-2 ${selectMode ? 'cursor-pointer' : ''}`}
                              onClick={selectMode ? () => toggleMessageSelected(message._id) : undefined}
                            >
                              {selectMode && (
                                <span
                                  className={`grid h-5 w-5 shrink-0 place-items-center rounded-md border transition ${
                                    selectedIds.has(message._id)
                                      ? 'border-teal-600 bg-teal-600 text-white'
                                      : 'border-slate-300 bg-white text-transparent'
                                  }`}
                                >
                                  <Check size={12} strokeWidth={3} />
                                </span>
                              )}
                              <span className="inline-flex max-w-[90%] items-center gap-1.5 rounded-full bg-teal-50 px-3 py-1.5 text-[11px] font-medium text-teal-800 ring-1 ring-teal-600/15">
                                <ScreenShare size={12} className="shrink-0 text-teal-600" />
                                <span className="truncate">{message.text}</span>
                              </span>
                            </div>
                          </Fragment>
                        );
                      }
                      return (
                        <Fragment key={message._id}>
                          {showDay && (
                            <div className="flex justify-center py-1">
                              <span className="rounded-full bg-white/90 px-3 py-1 text-[10px] font-semibold uppercase tracking-wide text-slate-500 shadow-sm">
                                {dayLabel(message.createdAt)}
                              </span>
                            </div>
                          )}
                          <div
                            id={`msg-${message._id}`}
                            className={`group flex items-center gap-2 ${mine ? 'justify-end' : 'justify-start'} ${
                              selectMode ? 'cursor-pointer' : ''
                            }`}
                            onClick={selectMode ? () => toggleMessageSelected(message._id) : undefined}
                          >
                            {selectMode && !mine && (
                              <span
                                className={`grid h-5 w-5 shrink-0 place-items-center rounded-md border transition ${
                                  selectedIds.has(message._id)
                                    ? 'border-teal-600 bg-teal-600 text-white'
                                    : 'border-slate-300 bg-white text-transparent'
                                }`}
                              >
                                <Check size={12} strokeWidth={3} />
                              </span>
                            )}
                            {!mine && (
                              <Avatar name={sender?.name} src={sender?.profilePhoto} size="h-8 w-8" />
                            )}
                            <div
                              className={`flex max-w-[88%] flex-col sm:max-w-[74%] ${
                                mine ? 'items-end' : 'items-start'
                              }`}
                            >
                              <div className="mb-0.5 flex flex-wrap items-center gap-1.5 px-1 text-[11px] text-slate-500">
                                <span className="font-semibold text-slate-700">
                                  {mine ? 'You' : sender?.name || 'Member'}
                                </span>
                                {sender?.role && (
                                  <span
                                    className={`rounded-full px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide ring-1 ring-inset ${
                                      ROLE_TONE[sender.role] || ROLE_TONE.employee
                                    }`}
                                  >
                                    {roleLabel(sender.role)}
                                  </span>
                                )}
                              </div>
                              {isSticker ? (
                                <div
                                  className="select-none px-1 py-0.5 text-5xl leading-none drop-shadow-sm"
                                  title="Sticker"
                                >
                                  {message.sticker}
                                </div>
                              ) : (
                                <div
                                  className={`w-full rounded-2xl px-3 py-2 text-sm shadow-sm ${
                                    mine
                                      ? 'rounded-br-sm bg-teal-700 text-white'
                                      : 'rounded-bl-sm border border-slate-200 bg-white text-slate-800'
                                  }`}
                                >
                                  <MessageContent
                                    message={message}
                                    mine={mine}
                                    userId={user?._id}
                                    onVote={votePoll}
                                    voting={votingId === message._id}
                                    onOpenDirect={openDirectFromCard}
                                  />
                                </div>
                              )}
                              <span className="mt-0.5 flex items-center gap-1 px-1 text-[10px] text-slate-400">
                                {messageStamp(message.createdAt)}
                                {message.favorite && (
                                  <Star size={10} className="fill-amber-400 text-amber-400" aria-label="Starred" />
                                )}
                                {message.pinned && <Pin size={10} className="text-slate-400" aria-label="Pinned" />}
                                {mine && <Check size={11} className="text-teal-600" />}
                              </span>
                              {!selectMode && (
                                <div
                                  className={`mt-0.5 flex items-center gap-0.5 px-1 opacity-0 transition group-hover:opacity-100 ${
                                    mine ? 'justify-end' : 'justify-start'
                                  }`}
                                >
                                  <button
                                    type="button"
                                    onClick={(event) => { event.stopPropagation(); toggleMessageFavorite(message); }}
                                    className={`rounded-md p-1 transition hover:bg-slate-100 ${message.favorite ? 'text-amber-500' : 'text-slate-400'}`}
                                    title={message.favorite ? 'Remove star' : 'Star message'}
                                    aria-label="Star message"
                                  >
                                    <Star size={12} fill={message.favorite ? 'currentColor' : 'none'} />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={(event) => { event.stopPropagation(); toggleMessagePin(message); }}
                                    className={`rounded-md p-1 transition hover:bg-slate-100 ${message.pinned ? 'text-teal-600' : 'text-slate-400'}`}
                                    title={message.pinned ? 'Unpin message' : 'Pin message'}
                                    aria-label="Pin message"
                                  >
                                    <Pin size={12} />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={(event) => { event.stopPropagation(); openForward([message._id]); }}
                                    className="rounded-md p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
                                    title="Forward message"
                                    aria-label="Forward message"
                                  >
                                    <Forward size={12} />
                                  </button>
                                </div>
                              )}
                            </div>
                            {mine && <Avatar name={user?.name} src={user?.profilePhoto} size="h-8 w-8" />}
                            {selectMode && mine && (
                              <span
                                className={`grid h-5 w-5 shrink-0 place-items-center rounded-md border transition ${
                                  selectedIds.has(message._id)
                                    ? 'border-teal-600 bg-teal-600 text-white'
                                    : 'border-slate-300 bg-white text-transparent'
                                }`}
                              >
                                <Check size={12} strokeWidth={3} />
                              </span>
                            )}
                          </div>
                        </Fragment>
                      );
                    })}
                  </div>
                </div>

                {selectMode && (
                  <div className="flex items-center justify-between gap-3 border-t border-slate-200 bg-white px-4 py-2.5">
                    <p className="text-xs font-semibold text-slate-600">
                      {selectedIds.size} selected
                    </p>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={bulkStarSelected}
                        disabled={!selectedIds.size || deletingMessages}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
                        title="Star selected messages"
                      >
                        <Star size={13} /> Star
                      </button>
                      <button
                        type="button"
                        onClick={bulkForwardSelected}
                        disabled={!selectedIds.size || deletingMessages}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
                        title="Forward selected messages"
                      >
                        <Forward size={13} /> Forward
                      </button>
                      <button
                        type="button"
                        onClick={toggleSelectMode}
                        className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmAction('delete')}
                        disabled={!selectedIds.size || deletingMessages}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-rose-500 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        <Trash2 size={13} /> Delete selected
                      </button>
                    </div>
                  </div>
                )}

                <form onSubmit={submitMessage} className="border-t border-slate-200 bg-[#f0f2f5] p-3">
                  <div className="mx-auto max-w-4xl">
                    <Alert>{composerError}</Alert>
                    {pending && (
                      <div className="mb-2 flex items-center gap-3 rounded-2xl border border-teal-200 bg-white px-3 py-2 shadow-sm">
                        {pendingPreview ? (
                          <img
                            src={pendingPreview}
                            alt="Attachment preview"
                            className="h-11 w-11 rounded-lg object-cover"
                          />
                        ) : (
                          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-slate-100 text-slate-600">
                            {pending.kind === 'video' ? (
                              <ImageIcon size={18} />
                            ) : pending.kind === 'audio' ? (
                              <Music size={18} />
                            ) : (
                              <FileText size={18} />
                            )}
                          </span>
                        )}
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-semibold text-slate-700">{pending.file.name}</p>
                          <p className="text-[10px] text-slate-400">
                            {pending.kind === 'image'
                              ? 'Photo'
                              : pending.kind === 'video'
                                ? 'Video'
                                : pending.kind === 'audio'
                                  ? 'Audio'
                                  : 'Document'}{' '}
                            · {formatBytes(pending.file.size)} · ready to send
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={clearPending}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                          aria-label="Remove attachment"
                        >
                          <X size={15} />
                        </button>
                      </div>
                    )}

                    <div className="flex items-end gap-2">
                      <div className="relative" ref={menuRef}>
                        <button
                          type="button"
                          onClick={() => setMenuOpen((open) => !open)}
                          className={`grid h-11 w-11 place-items-center rounded-full border bg-white transition ${
                            menuOpen
                              ? 'border-teal-500 text-teal-700 ring-4 ring-teal-600/10'
                              : 'border-slate-200 text-slate-500 hover:bg-slate-50'
                          }`}
                          title="Attach document, media, camera, audio, location and more"
                          aria-label="Open attachment menu"
                          aria-expanded={menuOpen}
                        >
                          <Paperclip size={19} />
                        </button>
                        {menuOpen && (
                          <div className="absolute bottom-full left-0 z-30 mb-3 w-[292px] rounded-2xl border border-slate-200 bg-white p-2 shadow-2xl">
                            <p className="px-2 pb-1.5 pt-1 text-[10px] font-bold uppercase tracking-[0.12em] text-slate-400">
                              Share
                            </p>
                            <div className="grid grid-cols-3 gap-1">
                              {attachmentOptions.map((option) => {
                                const Icon = option.icon;
                                return (
                                  <button
                                    key={option.key}
                                    type="button"
                                    onClick={option.action}
                                    className="flex flex-col items-center gap-1.5 rounded-xl px-1.5 py-2.5 text-[11px] font-medium text-slate-600 transition hover:bg-slate-50"
                                  >
                                    <span className={`grid h-10 w-10 place-items-center rounded-full ${option.tone}`}>
                                      <Icon size={18} />
                                    </span>
                                    <span className="text-center leading-tight">{option.label}</span>
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        )}
                      </div>

                      <textarea
                        rows={1}
                        value={text}
                        onChange={(event) => setText(event.target.value)}
                        onKeyDown={onComposerKeyDown}
                        placeholder="Write a message…"
                        className="max-h-32 min-h-11 flex-1 resize-y rounded-2xl border border-slate-200 bg-white px-4 py-2.5 text-sm outline-none focus:border-teal-600 focus:ring-4 focus:ring-teal-600/10"
                      />

                      <button
                        type="button"
                        onClick={() => openModal({ type: 'audio', initialMode: 'record' })}
                        className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                        title="Record a voice note"
                        aria-label="Record a voice note"
                      >
                        <Mic size={19} />
                      </button>
                      <button
                        type="submit"
                        disabled={sending || (!text.trim() && !pending)}
                        className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-teal-700 text-white shadow-sm transition hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-50"
                        title="Send message"
                        aria-label="Send message"
                      >
                        {sending ? (
                          <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
                        ) : (
                          <Send size={18} />
                        )}
                      </button>
                    </div>

                    <p className="mt-1.5 px-1 text-[10px] text-slate-400">
                      Enter sends · Shift+Enter adds a line · Photos, videos, audio and documents up to 25MB ·
                      Links are clickable
                    </p>

                    <input
                      ref={docInputRef}
                      type="file"
                      accept={DOCUMENT_ACCEPT}
                      className="hidden"
                      onChange={(event) => pickAttachment(event, 'document')}
                    />
                    <input
                      ref={mediaInputRef}
                      type="file"
                      accept="image/*,video/*"
                      className="hidden"
                      onChange={(event) => pickAttachment(event, 'media')}
                    />
                  </div>
                </form>

                {infoOpen && (
                  <ChatInfoDrawer
                    info={infoData}
                    loading={infoLoading}
                    users={users}
                    currentUserId={user?._id}
                    onClose={() => setInfoOpen(false)}
                    onManageGroup={
                      activeRoom.type === 'group'
                        ? () => {
                            setInfoOpen(false);
                            openModal({ type: 'group', room: activeRoom });
                          }
                        : undefined
                    }
                    onUpdateMembers={activeRoom.type === 'group' ? updateGroupMembers : undefined}
                    onExport={exportChat}
                    onClear={() => {
                      setInfoOpen(false);
                      setConfirmAction('clear');
                    }}
                    onDeleteChat={() => {
                      setInfoOpen(false);
                      setConfirmAction('deleteChat');
                    }}
                    onExitGroup={
                      activeRoom.type === 'group'
                        ? () => {
                            setInfoOpen(false);
                            setConfirmAction('exitGroup');
                          }
                        : undefined
                    }
                    onToggleFavorite={toggleRoomFavorite}
                    onSetList={setRoomList}
                    onSetDisappear={() => setDisappearOpen(true)}
                    busy={roomBusy}
                  />
                )}
              </>
            ) : (
              <div className="grid flex-1 place-items-center">
                <div className="h-8 w-8 animate-spin rounded-full border-2 border-slate-200 border-t-teal-700" />
              </div>
            )}
          </section>
        </div>
      </div>

      {modal?.type === 'newChat' && (
        <NewChatModal users={users} onClose={() => setModal(null)} onSelect={startDirect} />
      )}
      {modal?.type === 'group' && (
        <GroupModal
          users={users}
          room={modal.room || null}
          currentUserId={user?._id}
          onClose={() => setModal(null)}
          onSave={modal.room ? saveGroup : createGroup}
        />
      )}
      {modal?.type === 'contact' && (
        <ContactModal
          users={users}
          onClose={() => setModal(null)}
          onShare={(person) => sendFromModal({ type: 'contact', userId: person._id })}
        />
      )}
      {modal?.type === 'poll' && (
        <PollModal
          onClose={() => setModal(null)}
          onSend={(payload) => sendFromModal({ type: 'poll', ...payload })}
        />
      )}
      {modal?.type === 'event' && (
        <EventModal
          onClose={() => setModal(null)}
          onSend={(payload) => sendFromModal({ type: 'event', ...payload })}
        />
      )}
      {modal?.type === 'location' && (
        <LocationModal
          onClose={() => setModal(null)}
          onSend={(payload) => sendFromModal({ type: 'location', ...payload })}
        />
      )}
      {modal?.type === 'audio' && (
        <AudioModal
          initialMode={modal.initialMode || 'record'}
          onClose={() => setModal(null)}
          onAttach={(file) => attachFromModal(file, 'audio')}
        />
      )}
      {modal?.type === 'camera' && (
        <CameraModal
          onClose={() => setModal(null)}
          onAttach={(file) => attachFromModal(file, 'image')}
        />
      )}
      {modal?.type === 'sticker' && (
        <StickerModal
          onClose={() => setModal(null)}
          onSend={(sticker) => sendFromModal({ type: 'sticker', sticker })}
        />
      )}

      {forwardIds !== null && (() => {
        const needle = forwardQuery.trim().toLowerCase();
        const orgRoom = rooms.find((room) => room.type === 'organization');
        const groupRooms = rooms.filter((room) => room.type === 'group');
        const matches = (text) => !needle || text.toLowerCase().includes(needle);
        const filteredGroups = groupRooms.filter((room) =>
          matches(`${roomTitle(room)} ${room.description || ''}`),
        );
        const filteredPeople = users.filter((person) =>
          matches(
            [person.name, person.role, person.designation, person.department, person.branch, person.employeeCode || person.employeeId]
              .filter(Boolean)
              .join(' '),
          ),
        );
        const showOrg = orgRoom && matches(`${roomTitle(orgRoom)} organization company`);
        const renderRoomRow = (room) => {
          const key = `room:${room._id}`;
          const selected = forwardTargets.includes(key);
          return (
            <button
              key={key}
              type="button"
              onClick={() => toggleForwardTarget(key)}
              className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left transition ${
                selected ? 'bg-teal-50 ring-1 ring-teal-500' : 'hover:bg-slate-50'
              }`}
            >
              <span className={`grid h-5 w-5 shrink-0 place-items-center rounded-md border transition ${
                selected ? 'border-teal-600 bg-teal-600 text-white' : 'border-slate-300 bg-white text-transparent'
              }`}>
                <Check size={12} strokeWidth={3} />
              </span>
              {roomIcon(room)}
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium text-slate-700">{roomTitle(room)}</span>
                <span className="block truncate text-[10px] text-slate-400">
                  {room.type === 'group' ? `Group · ${(room.members || []).length} members` : 'Company-wide channel'}
                </span>
              </span>
            </button>
          );
        };
        const renderPersonRow = (person) => {
          const key = `user:${person._id}`;
          const selected = forwardTargets.includes(key);
          const subtitle = [person.role, person.department, person.branch].filter(Boolean).join(' · ');
          return (
            <button
              key={key}
              type="button"
              onClick={() => toggleForwardTarget(key)}
              className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left transition ${
                selected ? 'bg-teal-50 ring-1 ring-teal-500' : 'hover:bg-slate-50'
              }`}
            >
              <span className={`grid h-5 w-5 shrink-0 place-items-center rounded-md border transition ${
                selected ? 'border-teal-600 bg-teal-600 text-white' : 'border-slate-300 bg-white text-transparent'
              }`}>
                <Check size={12} strokeWidth={3} />
              </span>
              <Avatar name={person.name} src={person.profilePhoto} size="h-8 w-8" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium text-slate-700">{person.name}</span>
                <span className="block truncate text-[10px] capitalize text-slate-400">{subtitle}</span>
              </span>
              <span className="rounded-full bg-slate-100 px-1.5 py-0.5 text-[9px] font-bold uppercase text-slate-500">
                {person.role}
              </span>
            </button>
          );
        };
        return (
          <div className="fixed inset-0 z-50 grid place-items-center bg-slate-900/50 p-4" onClick={() => !forwarding && setForwardIds(null)}>
            <div className="flex max-h-[85vh] w-full max-w-md flex-col rounded-2xl bg-white shadow-2xl" onClick={(e) => e.stopPropagation()}>
              <div className="border-b border-slate-100 p-4 pb-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-slate-900">
                    Forward {forwardIds.length} message{forwardIds.length === 1 ? '' : 's'}
                  </h3>
                  {forwardTargets.length > 0 && (
                    <span className="rounded-full bg-teal-600 px-2 py-0.5 text-[10px] font-bold text-white">
                      {forwardTargets.length} selected
                    </span>
                  )}
                </div>
                <div className="relative mt-2.5">
                  <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    autoFocus
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm outline-none focus:border-teal-500 focus:bg-white"
                    placeholder="Search groups, people, role, department…"
                    value={forwardQuery}
                    onChange={(e) => setForwardQuery(e.target.value)}
                  />
                </div>
              </div>
              <div className="flex-1 space-y-3 overflow-y-auto p-3">
                {showOrg && (
                  <div>
                    <p className="px-1 pb-1 text-[10px] font-bold uppercase tracking-wide text-slate-400">Chats</p>
                    {renderRoomRow(orgRoom)}
                  </div>
                )}
                {filteredGroups.length > 0 && (
                  <div>
                    <p className="px-1 pb-1 text-[10px] font-bold uppercase tracking-wide text-slate-400">Groups</p>
                    <div className="space-y-0.5">{filteredGroups.map(renderRoomRow)}</div>
                  </div>
                )}
                {filteredPeople.length > 0 && (
                  <div>
                    <p className="px-1 pb-1 text-[10px] font-bold uppercase tracking-wide text-slate-400">People</p>
                    <div className="space-y-0.5">{filteredPeople.map(renderPersonRow)}</div>
                  </div>
                )}
                {!showOrg && !filteredGroups.length && !filteredPeople.length && (
                  <p className="py-8 text-center text-xs text-slate-400">No chats or people match your search.</p>
                )}
              </div>
              <div className="flex justify-end gap-2 border-t border-slate-100 p-3">
                <button type="button" onClick={() => setForwardIds(null)} className="rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50">
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={sendForward}
                  disabled={!forwardTargets.length || forwarding}
                  className="rounded-xl bg-teal-700 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-teal-800 disabled:opacity-50"
                >
                  {forwarding ? 'Forwarding…' : `Forward${forwardTargets.length ? ` (${forwardTargets.length})` : ''}`}
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {disappearOpen && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-slate-900/50 p-4" onClick={() => !roomBusy && setDisappearOpen(false)}>
          <div className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center gap-2.5">
              <span className="grid h-9 w-9 place-items-center rounded-full bg-slate-100 text-slate-500">
                <TimerOff size={16} />
              </span>
              <div>
                <h3 className="text-sm font-bold text-slate-900">Disappearing messages</h3>
                <p className="text-[11px] text-slate-400">Messages vanish for you after the selected time.</p>
              </div>
            </div>
            <div className="mt-4 space-y-1.5">
              {[
                { hours: 0, label: 'Off', hint: 'Keep all messages' },
                { hours: 24, label: '24 hours', hint: 'Delete a day after sending' },
                { hours: 168, label: '7 days', hint: 'Delete a week after sending' },
                { hours: 720, label: '30 days', hint: 'Delete a month after sending' },
              ].map((option) => (
                <button
                  key={option.hours}
                  type="button"
                  onClick={() => setDisappearHours(option.hours)}
                  disabled={roomBusy}
                  className={`flex w-full items-center justify-between rounded-xl border px-3.5 py-2.5 text-left text-sm transition ${
                    (activeRoom?.state?.disappearHours || 0) === option.hours
                      ? 'border-teal-500 bg-teal-50 font-semibold text-teal-800'
                      : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <span>{option.label}</span>
                  <span className="text-[10px] text-slate-400">{option.hint}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {listOpen && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-slate-900/50 p-4" onClick={() => !roomBusy && setListOpen(false)}>
          <div className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center gap-2.5">
              <span className="grid h-9 w-9 place-items-center rounded-full bg-teal-50 text-teal-600">
                <ListPlus size={16} />
              </span>
              <div>
                <h3 className="text-sm font-bold text-slate-900">Add to list</h3>
                <p className="text-[11px] text-slate-400">Tag this chat to find it later.</p>
              </div>
            </div>
            <div className="mt-4 flex flex-wrap gap-1.5">
              {['Work', 'Personal', 'Important', 'Follow up', 'Clients'].map((tag) => (
                <button
                  key={tag}
                  type="button"
                  onClick={() => setRoomList(tag === activeRoom?.state?.listTag ? '' : tag)}
                  disabled={roomBusy}
                  className={`rounded-full px-3 py-1.5 text-xs font-semibold ring-1 ring-inset transition ${
                    activeRoom?.state?.listTag === tag
                      ? 'bg-teal-600 text-white ring-teal-600'
                      : 'bg-white text-slate-600 ring-slate-200 hover:ring-teal-400'
                  }`}
                >
                  {tag}
                </button>
              ))}
            </div>
            <div className="mt-3 flex gap-2">
              <input
                className={inputClass}
                placeholder="Custom tag…"
                value={customListTag}
                onChange={(e) => setCustomListTag(e.target.value)}
              />
              <button
                type="button"
                className="rounded-xl bg-teal-700 px-3.5 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
                disabled={!customListTag.trim() || roomBusy}
                onClick={() => setRoomList(customListTag.trim())}
              >
                Set
              </button>
            </div>
            {activeRoom?.state?.listTag && (
              <button
                type="button"
                onClick={() => setRoomList('')}
                disabled={roomBusy}
                className="mt-3 text-[11px] font-semibold text-rose-500 hover:underline"
              >
                Remove from list
              </button>
            )}
          </div>
        </div>
      )}

      {confirmAction && (
        <div
          className="fixed inset-0 z-50 grid place-items-center bg-slate-900/50 p-4"
          onClick={() => !deletingMessages && setConfirmAction(null)}
        >
          <div
            className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-2xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-start gap-3">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-rose-100 text-rose-600">
                {confirmAction === 'exitGroup' ? <LogOut size={18} /> : <Trash2 size={18} />}
              </span>
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-slate-900">{confirmCopy.title}</h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-500">{confirmCopy.body}</p>
              </div>
            </div>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmAction(null)}
                disabled={deletingMessages}
                className="rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={runConfirmAction}
                disabled={deletingMessages}
                className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-rose-500 disabled:opacity-50"
              >
                {deletingMessages ? (
                  <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white/40 border-t-white" />
                ) : confirmAction === 'exitGroup' ? (
                  <LogOut size={13} />
                ) : (
                  <Trash2 size={13} />
                )}
                {confirmCopy.confirm}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
