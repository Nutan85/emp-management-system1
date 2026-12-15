import { useEffect, useRef, useState } from 'react';
import { Camera, Check, LocateFixed, Mic, Search, Square, Upload } from 'lucide-react';
import { Alert, Avatar, Modal, btnDanger, btnGhost, btnPrimary, inputClass, labelClass } from '../ui';
import {
  MAX_CHAT_FILE_BYTES,
  ROLE_TONE,
  formatBytes,
  locationMapLink,
  roleLabel,
} from '../../lib/chat';

const RECORD_MIME_CANDIDATES = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'];
const STICKERS = ['👍', '👏', '🎉', '❤️', '😂', '🙏', '🔥', '✅', '🚀', '😊', '👌', '💯', '📌', '⚠️', '🎂', '☕', '🙌', '😎', '🤝', '📣'];

const matchesUser = (user, query) => {
  const needle = query.trim().toLowerCase();
  if (!needle) return true;
  return [user.name, user.email, user.employeeId, user.employeeCode, user.designation, user.department, user.role]
    .filter(Boolean)
    .join(' ')
    .toLowerCase()
    .includes(needle);
};

function UserInfo({ user }) {
  return (
    <>
      <Avatar name={user.name} src={user.profilePhoto} size="h-9 w-9" />
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-1.5">
          <span className="truncate text-sm font-semibold text-slate-800">{user.name}</span>
          <span
            className={`rounded-full px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide ring-1 ring-inset ${
              ROLE_TONE[user.role] || ROLE_TONE.employee
            }`}
          >
            {roleLabel(user.role)}
          </span>
        </span>
        <span className="mt-0.5 block truncate text-[11px] text-slate-500">
          {[user.designation, user.department, user.employeeId ? `ID ${user.employeeId}` : ''].filter(Boolean).join(' · ') ||
            user.email}
        </span>
      </span>
    </>
  );
}

function SearchInput({ value, onChange, placeholder }) {
  return (
    <div className="relative">
      <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
      <input
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        className={`${inputClass} pl-9`}
      />
    </div>
  );
}

export function NewChatModal({ users, onClose, onSelect }) {
  const [query, setQuery] = useState('');
  const [busyId, setBusyId] = useState('');
  const [error, setError] = useState('');
  const filtered = users.filter((user) => matchesUser(user, query));

  async function choose(user) {
    setBusyId(user._id);
    setError('');
    try {
      await onSelect(user);
    } catch (err) {
      setError(err.message);
      setBusyId('');
    }
  }

  return (
    <Modal title="New direct chat" onClose={onClose}>
      <div className="space-y-3">
        <p className="text-xs text-slate-500">
          Search any employee, manager or admin to start a private 1-to-1 conversation.
        </p>
        <Alert>{error}</Alert>
        <SearchInput value={query} onChange={setQuery} placeholder="Search by name, ID, role or department…" />
        <div className="max-h-80 space-y-1 overflow-y-auto pr-1">
          {filtered.map((user) => (
            <button
              key={user._id}
              type="button"
              disabled={busyId === user._id}
              onClick={() => choose(user)}
              className="flex w-full items-center gap-3 rounded-xl border border-transparent px-2.5 py-2 text-left transition hover:border-teal-200 hover:bg-teal-50/60 disabled:opacity-60"
            >
              <UserInfo user={user} />
              <span className="shrink-0 rounded-lg bg-teal-700 px-2.5 py-1 text-[10px] font-semibold text-white">
                {busyId === user._id ? 'Opening…' : 'Message'}
              </span>
            </button>
          ))}
          {!filtered.length && (
            <p className="py-8 text-center text-xs text-slate-400">No colleagues match “{query}”.</p>
          )}
        </div>
      </div>
    </Modal>
  );
}

export function GroupModal({ users, room, currentUserId, onClose, onSave }) {
  const editing = Boolean(room);
  const [name, setName] = useState(room?.name || '');
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState(() => new Set((room?.members || []).map((member) => String(member._id || member))));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const filtered = users.filter((user) => matchesUser(user, query));

  function toggle(id) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function submit(event) {
    event.preventDefault();
    const cleanName = name.trim();
    const memberIds = new Set(selected);
    if (currentUserId) memberIds.add(String(currentUserId));
    if (cleanName.length < 2) {
      setError('Group name must be at least 2 characters');
      return;
    }
    if (memberIds.size < 2) {
      setError('Select at least one colleague for the group');
      return;
    }
    setSaving(true);
    setError('');
    try {
      await onSave({ name: cleanName, memberIds: [...memberIds] });
    } catch (err) {
      setError(err.message);
      setSaving(false);
    }
  }

  const memberCount = selected.size + (selected.has(String(currentUserId)) ? 0 : 1);

  return (
    <Modal title={editing ? 'Manage group' : 'New group chat'} onClose={onClose}>
      <form onSubmit={submit} className="space-y-3">
        <Alert>{error}</Alert>
        <label className="block">
          <span className={labelClass}>Group name</span>
          <input
            value={name}
            onChange={(event) => setName(event.target.value)}
            maxLength={80}
            placeholder="e.g. Site Commissioning Team"
            className={inputClass}
          />
        </label>
        <div>
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <span className={`${labelClass} mb-0`}>Members</span>
            <span className="text-[11px] font-medium text-slate-500">{memberCount} in group</span>
          </div>
          <SearchInput value={query} onChange={setQuery} placeholder="Search colleagues to add…" />
          <div className="mt-2 max-h-64 space-y-1 overflow-y-auto rounded-xl border border-slate-200 p-1.5">
            {filtered.map((user) => {
              const active = selected.has(String(user._id));
              return (
                <button
                  key={user._id}
                  type="button"
                  onClick={() => toggle(String(user._id))}
                  className={`flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left transition ${
                    active ? 'bg-teal-50 ring-1 ring-teal-600/20' : 'hover:bg-slate-50'
                  }`}
                >
                  <UserInfo user={user} />
                  <span
                    className={`grid h-5 w-5 shrink-0 place-items-center rounded-md border ${
                      active ? 'border-teal-700 bg-teal-700 text-white' : 'border-slate-300 bg-white text-transparent'
                    }`}
                  >
                    <Check size={12} strokeWidth={3.5} />
                  </span>
                </button>
              );
            })}
            {!filtered.length && (
              <p className="py-6 text-center text-xs text-slate-400">No colleagues match your search.</p>
            )}
          </div>
          <p className="mt-1.5 text-[10px] text-slate-400">
            You are added automatically. Tap colleagues to add or remove them.
          </p>
        </div>
        <div className="flex justify-end gap-2 pt-1">
          <button type="button" className={btnGhost} onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className={btnPrimary} disabled={saving}>
            {saving ? 'Saving…' : editing ? 'Save changes' : 'Create group'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

export function ContactModal({ users, onClose, onShare }) {
  const [query, setQuery] = useState('');
  const [busyId, setBusyId] = useState('');
  const [error, setError] = useState('');
  const filtered = users.filter((user) => matchesUser(user, query));

  async function share(user) {
    setBusyId(user._id);
    setError('');
    try {
      await onShare(user);
    } catch (err) {
      setError(err.message);
      setBusyId('');
    }
  }

  return (
    <Modal title="Share a contact" onClose={onClose}>
      <div className="space-y-3">
        <p className="text-xs text-slate-500">Pick a colleague from the directory to share their contact card.</p>
        <Alert>{error}</Alert>
        <SearchInput value={query} onChange={setQuery} placeholder="Search the directory…" />
        <div className="max-h-80 space-y-1 overflow-y-auto pr-1">
          {filtered.map((user) => (
            <button
              key={user._id}
              type="button"
              disabled={busyId === user._id}
              onClick={() => share(user)}
              className="flex w-full items-center gap-3 rounded-xl border border-transparent px-2.5 py-2 text-left transition hover:border-indigo-200 hover:bg-indigo-50/60 disabled:opacity-60"
            >
              <UserInfo user={user} />
              <span className="shrink-0 rounded-lg bg-indigo-600 px-2.5 py-1 text-[10px] font-semibold text-white">
                {busyId === user._id ? 'Sharing…' : 'Share'}
              </span>
            </button>
          ))}
          {!filtered.length && (
            <p className="py-8 text-center text-xs text-slate-400">No colleagues match “{query}”.</p>
          )}
        </div>
      </div>
    </Modal>
  );
}

export function PollModal({ onClose, onSend }) {
  const [question, setQuestion] = useState('');
  const [options, setOptions] = useState(['', '']);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');

  function updateOption(index, value) {
    setOptions((prev) => prev.map((option, i) => (i === index ? value : option)));
  }

  function removeOption(index) {
    setOptions((prev) => (prev.length <= 2 ? prev : prev.filter((_, i) => i !== index)));
  }

  async function submit(event) {
    event.preventDefault();
    const cleanQuestion = question.trim();
    const cleanedOptions = options.map((option) => option.trim()).filter(Boolean);
    if (!cleanQuestion) {
      setError('Add a poll question');
      return;
    }
    if (cleanedOptions.length < 2) {
      setError('Add at least two options for the poll');
      return;
    }
    setSending(true);
    setError('');
    try {
      await onSend({ question: cleanQuestion, options: cleanedOptions });
    } catch (err) {
      setError(err.message);
      setSending(false);
    }
  }

  return (
    <Modal title="Create a poll" onClose={onClose}>
      <form onSubmit={submit} className="space-y-3">
        <Alert>{error}</Alert>
        <label className="block">
          <span className={labelClass}>Question</span>
          <input
            value={question}
            onChange={(event) => setQuestion(event.target.value)}
            maxLength={200}
            placeholder="e.g. Where should we have the team lunch?"
            className={inputClass}
          />
        </label>
        <div className="space-y-2">
          <span className={labelClass}>Options</span>
          {options.map((option, index) => (
            <div key={index} className="flex items-center gap-2">
              <input
                value={option}
                onChange={(event) => updateOption(index, event.target.value)}
                maxLength={120}
                placeholder={`Option ${index + 1}`}
                className={inputClass}
              />
              {options.length > 2 && (
                <button
                  type="button"
                  onClick={() => removeOption(index)}
                  className="shrink-0 rounded-lg border border-slate-200 px-2 py-2 text-[11px] font-medium text-slate-500 hover:bg-slate-50"
                >
                  Remove
                </button>
              )}
            </div>
          ))}
          {options.length < 6 && (
            <button
              type="button"
              onClick={() => setOptions((prev) => [...prev, ''])}
              className="text-xs font-semibold text-teal-700 hover:text-teal-800"
            >
              + Add option
            </button>
          )}
        </div>
        <div className="flex justify-end gap-2 pt-1">
          <button type="button" className={btnGhost} onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className={btnPrimary} disabled={sending}>
            {sending ? 'Posting…' : 'Post poll'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function defaultEventStart() {
  const date = new Date();
  date.setMinutes(0, 0, 0);
  date.setHours(date.getHours() + 1);
  const pad = (value) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function EventModal({ onClose, onSend }) {
  const [title, setTitle] = useState('');
  const [startsAt, setStartsAt] = useState(defaultEventStart);
  const [location, setLocation] = useState('');
  const [details, setDetails] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');

  async function submit(event) {
    event.preventDefault();
    if (!title.trim()) {
      setError('Add an event title');
      return;
    }
    const date = new Date(startsAt);
    if (!startsAt || Number.isNaN(date.getTime())) {
      setError('Choose a valid event date and time');
      return;
    }
    setSending(true);
    setError('');
    try {
      await onSend({
        title: title.trim(),
        startsAt: date.toISOString(),
        location: location.trim(),
        details: details.trim(),
      });
    } catch (err) {
      setError(err.message);
      setSending(false);
    }
  }

  return (
    <Modal title="Share an event" onClose={onClose}>
      <form onSubmit={submit} className="space-y-3">
        <Alert>{error}</Alert>
        <label className="block">
          <span className={labelClass}>Event title</span>
          <input
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            maxLength={120}
            placeholder="e.g. Weekly site review"
            className={inputClass}
          />
        </label>
        <label className="block">
          <span className={labelClass}>Date & time</span>
          <input
            type="datetime-local"
            value={startsAt}
            onChange={(event) => setStartsAt(event.target.value)}
            className={inputClass}
          />
        </label>
        <label className="block">
          <span className={labelClass}>Location (optional)</span>
          <input
            value={location}
            onChange={(event) => setLocation(event.target.value)}
            maxLength={160}
            placeholder="Meeting room, site or video call"
            className={inputClass}
          />
        </label>
        <label className="block">
          <span className={labelClass}>Details (optional)</span>
          <textarea
            rows={3}
            value={details}
            onChange={(event) => setDetails(event.target.value)}
            maxLength={1000}
            placeholder="Agenda, notes or joining instructions"
            className={`${inputClass} resize-y`}
          />
        </label>
        <div className="flex justify-end gap-2 pt-1">
          <button type="button" className={btnGhost} onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className={btnPrimary} disabled={sending}>
            {sending ? 'Sharing…' : 'Share event'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

export function LocationModal({ onClose, onSend }) {
  const [label, setLabel] = useState('');
  const [address, setAddress] = useState('');
  const [latitude, setLatitude] = useState('');
  const [longitude, setLongitude] = useState('');
  const [locating, setLocating] = useState(false);
  const [status, setStatus] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');

  const hasLatInput = latitude.trim() !== '';
  const hasLngInput = longitude.trim() !== '';
  const latNumber = hasLatInput ? Number(latitude) : null;
  const lngNumber = hasLngInput ? Number(longitude) : null;
  const coordsValid =
    hasLatInput &&
    hasLngInput &&
    Number.isFinite(latNumber) &&
    Number.isFinite(lngNumber) &&
    latNumber >= -90 &&
    latNumber <= 90 &&
    lngNumber >= -180 &&
    lngNumber <= 180;
  const previewLink = coordsValid ? locationMapLink({ latitude: latNumber, longitude: lngNumber }) : '';

  function useCurrentLocation() {
    if (!navigator.geolocation) {
      setError('Location is not available in this browser. Enter coordinates or an address instead.');
      return;
    }
    setLocating(true);
    setError('');
    setStatus('Getting your current position…');
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLatitude(position.coords.latitude.toFixed(6));
        setLongitude(position.coords.longitude.toFixed(6));
        if (!label.trim()) setLabel('Current location');
        setLocating(false);
        setStatus('Current location detected. Add a place name or address if helpful.');
      },
      (geoError) => {
        setLocating(false);
        setStatus('');
        setError(
          geoError?.code === 1
            ? 'Location permission was denied. Allow location access or enter it manually.'
            : 'Could not read your current location. Enter coordinates or an address instead.',
        );
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 },
    );
  }

  async function submit(event) {
    event.preventDefault();
    if (hasLatInput !== hasLngInput) {
      setError('Enter both latitude and longitude');
      return;
    }
    if (hasLatInput) {
      if (!Number.isFinite(latNumber) || latNumber < -90 || latNumber > 90) {
        setError('Latitude must be between -90 and 90');
        return;
      }
      if (!Number.isFinite(lngNumber) || lngNumber < -180 || lngNumber > 180) {
        setError('Longitude must be between -180 and 180');
        return;
      }
    }
    if (!hasLatInput && !address.trim()) {
      setError('Use your current location, enter coordinates, or type an address');
      return;
    }
    setSending(true);
    setError('');
    try {
      await onSend({
        label: label.trim(),
        address: address.trim(),
        latitude: hasLatInput ? latNumber : undefined,
        longitude: hasLngInput ? lngNumber : undefined,
      });
    } catch (err) {
      setError(err.message);
      setSending(false);
    }
  }

  return (
    <Modal title="Share a location" onClose={onClose}>
      <form onSubmit={submit} className="space-y-3">
        <Alert>{error}</Alert>
        <button type="button" className={`${btnGhost} w-full`} onClick={useCurrentLocation} disabled={locating}>
          <LocateFixed size={15} />
          {locating ? 'Locating…' : 'Use my current location'}
        </button>
        {status && <p className="text-[11px] text-slate-500">{status}</p>}
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block">
            <span className={labelClass}>Latitude</span>
            <input
              value={latitude}
              onChange={(event) => setLatitude(event.target.value)}
              inputMode="decimal"
              placeholder="e.g. 19.1136"
              className={inputClass}
            />
          </label>
          <label className="block">
            <span className={labelClass}>Longitude</span>
            <input
              value={longitude}
              onChange={(event) => setLongitude(event.target.value)}
              inputMode="decimal"
              placeholder="e.g. 72.8697"
              className={inputClass}
            />
          </label>
        </div>
        {previewLink && (
          <a
            href={previewLink}
            target="_blank"
            rel="noreferrer"
            className="block rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-50"
          >
            Preview on OpenStreetMap · {latNumber.toFixed(5)}, {lngNumber.toFixed(5)}
          </a>
        )}
        <label className="block">
          <span className={labelClass}>Place name (optional)</span>
          <input
            value={label}
            onChange={(event) => setLabel(event.target.value)}
            maxLength={120}
            placeholder="e.g. Andheri East site office"
            className={inputClass}
          />
        </label>
        <label className="block">
          <span className={labelClass}>Address / area (optional)</span>
          <input
            value={address}
            onChange={(event) => setAddress(event.target.value)}
            maxLength={300}
            placeholder="Street, landmark or area"
            className={inputClass}
          />
        </label>
        <div className="flex justify-end gap-2 pt-1">
          <button type="button" className={btnGhost} onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className={btnPrimary} disabled={sending}>
            {sending ? 'Sharing…' : 'Share location'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function formatDuration(seconds) {
  const mins = String(Math.floor(seconds / 60)).padStart(2, '0');
  const secs = String(seconds % 60).padStart(2, '0');
  return `${mins}:${secs}`;
}

export function AudioModal({ initialMode = 'record', onClose, onAttach }) {
  const [mode, setMode] = useState(initialMode === 'upload' ? 'upload' : 'record');
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [previewFile, setPreviewFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [error, setError] = useState('');
  const recorderRef = useRef(null);
  const streamRef = useRef(null);
  const chunksRef = useRef([]);
  const previewUrlRef = useRef('');
  const fileInputRef = useRef(null);

  function revokePreview() {
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = '';
    }
  }

  function setPreview(file) {
    revokePreview();
    const url = URL.createObjectURL(file);
    previewUrlRef.current = url;
    setPreviewFile(file);
    setPreviewUrl(url);
  }

  function clearPreview() {
    revokePreview();
    setPreviewFile(null);
    setPreviewUrl('');
  }

  function stopStream() {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
  }

  useEffect(() => {
    if (!recording) return undefined;
    const timer = setInterval(() => setSeconds((value) => value + 1), 1000);
    return () => clearInterval(timer);
  }, [recording]);

  useEffect(
    () => () => {
      const recorder = recorderRef.current;
      if (recorder) {
        recorder.onstop = null;
        try {
          if (recorder.state !== 'inactive') recorder.stop();
        } catch {
          // Ignore teardown errors from an already-stopped recorder.
        }
      }
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
      if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
    },
    [],
  );

  async function startRecording() {
    if (!navigator.mediaDevices?.getUserMedia || typeof window.MediaRecorder === 'undefined') {
      setError('Voice recording is not supported in this browser. Switch to Upload audio file instead.');
      return;
    }
    setError('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      let mimeType = '';
      try {
        mimeType =
          RECORD_MIME_CANDIDATES.find((candidate) => window.MediaRecorder.isTypeSupported(candidate)) || '';
      } catch {
        mimeType = '';
      }
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      chunksRef.current = [];
      recorder.ondataavailable = (event) => {
        if (event.data?.size) chunksRef.current.push(event.data);
      };
      recorder.onstop = () => {
        stream.getTracks().forEach((track) => track.stop());
        if (streamRef.current === stream) streamRef.current = null;
        const type = recorder.mimeType || mimeType || 'audio/webm';
        const blob = new Blob(chunksRef.current, { type });
        chunksRef.current = [];
        setRecording(false);
        setSeconds(0);
        if (blob.size > 0) {
          const ext = type.includes('mp4') ? 'm4a' : type.includes('ogg') ? 'ogg' : 'webm';
          setPreview(new File([blob], `voice-note-${Date.now()}.${ext}`, { type }));
        } else {
          setError('The recording was empty. Try recording again.');
        }
      };
      recorder.start();
      recorderRef.current = recorder;
      clearPreview();
      setSeconds(0);
      setRecording(true);
    } catch {
      stopStream();
      setError('Microphone permission is required to record a voice note. Allow the microphone or upload an audio file instead.');
    }
  }

  function stopRecording() {
    const recorder = recorderRef.current;
    if (recorder && recorder.state !== 'inactive') recorder.stop();
  }

  function onPickUpload(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (file.size > MAX_CHAT_FILE_BYTES) {
      setError('Audio file exceeds the 25MB limit');
      return;
    }
    if (!file.type.startsWith('audio/') && !/\.(mp3|m4a|wav|ogg|webm|aac)$/i.test(file.name)) {
      setError('Choose an audio file to share');
      return;
    }
    setError('');
    setPreview(file);
  }

  function switchMode(nextMode) {
    if (recording) return;
    setMode(nextMode);
    setError('');
  }

  return (
    <Modal title="Audio" onClose={onClose}>
      <div className="space-y-3">
        <div className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1">
          {[
            ['record', 'Record voice note'],
            ['upload', 'Upload audio file'],
          ].map(([key, label]) => (
            <button
              key={key}
              type="button"
              disabled={recording}
              onClick={() => switchMode(key)}
              className={`rounded-lg px-2 py-2 text-xs font-semibold transition disabled:opacity-60 ${
                mode === key ? 'bg-white text-teal-800 shadow-sm' : 'text-slate-500 hover:text-slate-700'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <Alert>{error}</Alert>

        {mode === 'record' && (
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 text-center">
            {recording ? (
              <div className="space-y-3">
                <span className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-rose-50 text-rose-600">
                  <Mic size={24} />
                </span>
                <div>
                  <p className="inline-flex items-center gap-2 text-sm font-semibold text-slate-800">
                    <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-rose-500" />
                    Recording… {formatDuration(seconds)}
                  </p>
                  <p className="mt-1 text-[11px] text-slate-500">Tap stop when you finish your voice note.</p>
                </div>
                <button type="button" className={btnDanger} onClick={stopRecording}>
                  <Square size={13} /> Stop recording
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                <span className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-teal-50 text-teal-700">
                  <Mic size={24} />
                </span>
                <div>
                  <p className="text-sm font-semibold text-slate-800">Record a voice note</p>
                  <p className="mt-1 text-[11px] text-slate-500">
                    Your browser will ask for microphone permission. You can preview before attaching.
                  </p>
                </div>
                <button type="button" className={btnPrimary} onClick={startRecording}>
                  <Mic size={15} /> Start recording
                </button>
              </div>
            )}
          </div>
        )}

        {mode === 'upload' && (
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 text-center">
            <input
              ref={fileInputRef}
              type="file"
              accept="audio/*"
              className="hidden"
              onChange={onPickUpload}
            />
            <span className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-amber-50 text-amber-700">
              <Upload size={24} />
            </span>
            <p className="mt-3 text-sm font-semibold text-slate-800">Upload an audio clip</p>
            <p className="mt-1 text-[11px] text-slate-500">MP3, M4A, WAV, OGG or WEBM up to 25MB.</p>
            <button
              type="button"
              className={`${btnGhost} mt-3`}
              onClick={() => fileInputRef.current?.click()}
            >
              <Upload size={15} /> Choose audio file
            </button>
          </div>
        )}

        {previewFile && (
          <div className="rounded-2xl border border-teal-200 bg-teal-50/50 p-3">
            <p className="mb-2 truncate text-xs font-semibold text-slate-700">{previewFile.name}</p>
            <audio src={previewUrl} controls className="w-full" />
            <div className="mt-2 flex items-center justify-between gap-2">
              <span className="text-[11px] text-slate-500">{formatBytes(previewFile.size)}</span>
              <button type="button" className="text-[11px] font-semibold text-slate-500 hover:text-slate-700" onClick={clearPreview}>
                Remove
              </button>
            </div>
          </div>
        )}

        <div className="flex justify-end gap-2 pt-1">
          <button type="button" className={btnGhost} onClick={onClose}>
            Cancel
          </button>
          <button
            type="button"
            className={btnPrimary}
            disabled={!previewFile || recording}
            onClick={() => previewFile && onAttach(previewFile)}
          >
            {mode === 'record' ? 'Attach voice note' : 'Attach audio'}
          </button>
        </div>
      </div>
    </Modal>
  );
}

export function CameraModal({ onClose, onAttach }) {
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const fallbackRef = useRef(null);
  const previewUrlRef = useRef('');
  const mountedRef = useRef(true);
  const [starting, setStarting] = useState(true);
  const [ready, setReady] = useState(false);
  const [previewFile, setPreviewFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [error, setError] = useState('');

  function stopStream() {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    setReady(false);
  }

  async function startCamera() {
    setStarting(true);
    setError('');
    stopStream();
    if (!navigator.mediaDevices?.getUserMedia) {
      setError('Live camera is not available in this browser. Use the device camera / photo picker below.');
      setStarting(false);
      return;
    }
    try {
      let stream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
      } catch {
        stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      }
      if (!mountedRef.current) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => {});
      }
      setReady(true);
    } catch {
      setError('Camera permission is unavailable. Use the device camera / photo picker below instead.');
    } finally {
      if (mountedRef.current) setStarting(false);
    }
  }

  useEffect(() => {
    mountedRef.current = true;
    startCamera();
    return () => {
      mountedRef.current = false;
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
      if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function showPreview(file) {
    if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
    const url = URL.createObjectURL(file);
    previewUrlRef.current = url;
    setPreviewFile(file);
    setPreviewUrl(url);
  }

  async function capture() {
    const video = videoRef.current;
    if (!video || !video.videoWidth) {
      setError('Camera is not ready yet. Wait for the preview or use the photo picker.');
      return;
    }
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const context = canvas.getContext('2d');
    context.drawImage(video, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.9));
    if (!blob) {
      setError('Could not capture the photo. Try again.');
      return;
    }
    stopStream();
    showPreview(new File([blob], `camera-${Date.now()}.jpg`, { type: 'image/jpeg' }));
  }

  function onFallback(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('Choose an image from the device camera or gallery.');
      return;
    }
    if (file.size > MAX_CHAT_FILE_BYTES) {
      setError('Photo exceeds the 25MB limit');
      return;
    }
    setError('');
    stopStream();
    showPreview(file);
  }

  function retake() {
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = '';
    }
    setPreviewFile(null);
    setPreviewUrl('');
    startCamera();
  }

  return (
    <Modal title="Camera" onClose={onClose}>
      <div className="space-y-3">
        <Alert>{error}</Alert>
        {previewUrl ? (
          <img
            src={previewUrl}
            alt="Captured preview"
            className="max-h-80 w-full rounded-2xl bg-slate-900 object-contain"
          />
        ) : (
          <div className="relative overflow-hidden rounded-2xl bg-slate-900">
            <video ref={videoRef} playsInline muted autoPlay className="aspect-video w-full object-cover" />
            {!ready && !error && (
              <div className="absolute inset-0 grid place-items-center bg-slate-950/50 text-xs font-medium text-white">
                {starting ? 'Starting camera…' : 'Preparing camera…'}
              </div>
            )}
          </div>
        )}
        <input
          ref={fallbackRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          onChange={onFallback}
        />
        {!previewUrl && (
          <button type="button" className={`${btnGhost} w-full`} onClick={() => fallbackRef.current?.click()}>
            <Camera size={15} /> Use device camera / choose photo
          </button>
        )}
        <div className="flex justify-end gap-2 pt-1">
          {previewUrl ? (
            <>
              <button type="button" className={btnGhost} onClick={retake}>
                Retake
              </button>
              <button
                type="button"
                className={btnPrimary}
                onClick={() => previewFile && onAttach(previewFile)}
              >
                Attach photo
              </button>
            </>
          ) : (
            <>
              <button type="button" className={btnGhost} onClick={onClose}>
                Cancel
              </button>
              <button type="button" className={btnPrimary} disabled={!ready} onClick={capture}>
                <Camera size={15} /> Capture photo
              </button>
            </>
          )}
        </div>
      </div>
    </Modal>
  );
}

export function StickerModal({ onClose, onSend }) {
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');

  async function pick(sticker) {
    setBusy(sticker);
    setError('');
    try {
      await onSend(sticker);
    } catch (err) {
      setError(err.message);
      setBusy('');
    }
  }

  return (
    <Modal title="Sticker" onClose={onClose}>
      <div className="space-y-3">
        <Alert>{error}</Alert>
        <p className="text-xs text-slate-500">Tap a sticker to send it instantly.</p>
        <div className="grid grid-cols-5 gap-2">
          {STICKERS.map((sticker) => (
            <button
              key={sticker}
              type="button"
              disabled={Boolean(busy)}
              onClick={() => pick(sticker)}
              className="grid aspect-square place-items-center rounded-2xl border border-slate-200 bg-slate-50 text-3xl transition hover:-translate-y-0.5 hover:border-teal-300 hover:bg-teal-50 disabled:opacity-60"
              title={`Send ${sticker}`}
            >
              {sticker}
            </button>
          ))}
        </div>
      </div>
    </Modal>
  );
}
