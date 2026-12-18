import { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpRight,
  BellOff,
  Download,
  FileText,
  Link2,
  ListPlus,
  Loader2,
  LogOut,
  Mail,
  Phone,
  Star,
  Trash2,
  UserMinus,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { Avatar, btnGhost, btnPrimary, inputClass } from './ui';

const DISAPPEAR_OPTIONS = [
  { hours: 0, label: 'Off' },
  { hours: 24, label: '24 hours' },
  { hours: 168, label: '7 days' },
  { hours: 720, label: '30 days' },
];

const LIST_TAGS = ['Work', 'Personal', 'Important', 'Follow up', 'Clients'];

function mediaKind(message) {
  if (message.type === 'image') return 'image';
  if (message.type === 'video') return 'video';
  if (message.type === 'audio') return 'audio';
  return 'document';
}

function starredText(message) {
  if (message.text) return message.text;
  switch (message.type) {
    case 'image': return 'Photo';
    case 'video': return 'Video';
    case 'audio': return 'Voice message';
    case 'document': return `Document: ${message.mediaName || 'file'}`;
    case 'sticker': return `${message.sticker || ''} Sticker`.trim();
    case 'poll': return `Poll: ${message.poll?.question || ''}`;
    case 'event': return `Event: ${message.event?.title || ''}`;
    case 'location': return 'Shared location';
    case 'contact': return `Contact: ${message.contact?.name || 'Colleague'}`;
    default: return '';
  }
}

function ActionRow({ icon: Icon, label, hint, danger, onClick, disabled }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`flex w-full items-center gap-3 px-4 py-3 text-left text-sm font-medium transition hover:bg-slate-50 disabled:opacity-50 ${
        danger ? 'text-rose-600' : 'text-slate-700'
      }`}
    >
      <Icon size={17} className={danger ? 'text-rose-500' : 'text-slate-400'} />
      <span className="flex-1">{label}</span>
      {hint && <span className="text-[11px] text-slate-400">{hint}</span>}
    </button>
  );
}

export default function ChatInfoDrawer({
  info,
  loading,
  users = [],
  currentUserId,
  onClose,
  onManageGroup,
  onUpdateMembers,
  onExport,
  onClear,
  onDeleteChat,
  onExitGroup,
  onToggleFavorite,
  onSetList,
  onSetDisappear,
  busy,
}) {
  const [tab, setTab] = useState('media');
  const [addMemberId, setAddMemberId] = useState('');
  const [listOpen, setListOpen] = useState(false);
  const [customTag, setCustomTag] = useState('');

  const room = info?.room || null;
  const members = info?.members || [];
  const media = info?.media || [];
  const docs = info?.docs || [];
  const links = info?.links || [];
  const starred = info?.starred || [];

  const isGroup = room?.type === 'group';
  const isOrg = room?.type === 'organization';
  const peer = useMemo(
    () => (room?.type === 'direct' ? members.find((m) => String(m._id) !== String(currentUserId)) : null),
    [room, members, currentUserId]
  );
  const state = room?.state || {};
  const disappearLabel = DISAPPEAR_OPTIONS.find((o) => o.hours === (state.disappearHours || 0))?.label || 'Off';

  useEffect(() => {
    setTab('media');
    setListOpen(false);
    setAddMemberId('');
  }, [room?._id]);

  const mediaItems = media.filter((m) => ['image', 'video', 'audio'].includes(m.type));
  const counts = { media: mediaItems.length, links: links.length, docs: docs.length, starred: starred.length };

  function removeMember(member) {
    const ids = members.map((m) => String(m._id)).filter((id) => id !== String(member._id));
    onUpdateMembers?.(ids);
  }

  function addMember() {
    if (!addMemberId) return;
    const ids = [...members.map((m) => String(m._id)), addMemberId];
    onUpdateMembers?.(ids);
    setAddMemberId('');
  }

  const title = isGroup ? room?.name || 'Group' : isOrg ? 'Organization' : peer?.name || 'Chat';

  return (
    <aside className="absolute inset-y-0 right-0 z-40 flex w-full max-w-sm flex-col border-l border-slate-200 bg-white shadow-2xl">
      <div className="flex items-center gap-3 border-b border-slate-200 px-4 py-3">
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
          aria-label="Close info"
        >
          <X size={18} />
        </button>
        <h3 className="text-sm font-bold text-slate-900">{isGroup ? 'Group info' : 'Contact info'}</h3>
      </div>

      {loading && !info ? (
        <div className="grid flex-1 place-items-center">
          <Loader2 size={22} className="animate-spin text-teal-700" />
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto">
          {/* Identity card */}
          <div className="flex flex-col items-center border-b border-slate-100 px-4 pb-5 pt-6 text-center">
            {isGroup || isOrg ? (
              <span className="grid h-20 w-20 place-items-center rounded-full bg-teal-700 text-white">
                <Users size={34} />
              </span>
            ) : (
              <Avatar name={peer?.name} src={peer?.profilePhoto} size="h-20 w-20 text-2xl" />
            )}
            <p className="mt-3 text-base font-bold text-slate-900">{title}</p>
            <p className="mt-0.5 text-xs text-slate-500">
              {isGroup
                ? `${members.length} member${members.length === 1 ? '' : 's'}`
                : isOrg
                  ? 'Company-wide channel'
                  : [peer?.role, peer?.designation].filter(Boolean).join(' · ')}
            </p>
            {peer && (
              <div className="mt-3 grid w-full grid-cols-2 gap-2 text-left">
                {peer.phone && (
                  <p className="flex items-center gap-1.5 truncate rounded-lg bg-slate-50 px-2.5 py-1.5 text-[11px] text-slate-600">
                    <Phone size={11} className="shrink-0 text-slate-400" /> {peer.phone}
                  </p>
                )}
                {peer.email && (
                  <p className="flex items-center gap-1.5 truncate rounded-lg bg-slate-50 px-2.5 py-1.5 text-[11px] text-slate-600">
                    <Mail size={11} className="shrink-0 text-slate-400" /> {peer.email}
                  </p>
                )}
              </div>
            )}
            {isGroup && room?.description && (
              <p className="mt-3 w-full rounded-xl bg-slate-50 px-3 py-2 text-left text-xs text-slate-600">
                {room.description}
              </p>
            )}
          </div>

          {/* Actions */}
          <div className="border-b border-slate-100">
            <ActionRow
              icon={BellOff}
              label="Disappearing messages"
              hint={disappearLabel}
              onClick={onSetDisappear}
              disabled={busy}
            />
            <ActionRow
              icon={Star}
              label={state.favorite ? 'Remove from favourites' : 'Add to favourites'}
              onClick={onToggleFavorite}
              disabled={busy}
            />
            <div>
              <ActionRow
                icon={ListPlus}
                label="Add to list"
                hint={state.listTag || undefined}
                onClick={() => setListOpen((open) => !open)}
                disabled={busy}
              />
              {listOpen && (
                <div className="border-t border-slate-100 bg-slate-50/60 px-4 py-3">
                  <div className="flex flex-wrap gap-1.5">
                    {LIST_TAGS.map((tag) => (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => { onSetList(tag === state.listTag ? '' : tag); setListOpen(false); }}
                        className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ring-1 ring-inset transition ${
                          state.listTag === tag
                            ? 'bg-teal-600 text-white ring-teal-600'
                            : 'bg-white text-slate-600 ring-slate-200 hover:ring-teal-400'
                        }`}
                      >
                        {tag}
                      </button>
                    ))}
                  </div>
                  <div className="mt-2 flex gap-2">
                    <input
                      className={inputClass}
                      placeholder="Custom tag…"
                      value={customTag}
                      onChange={(event) => setCustomTag(event.target.value)}
                    />
                    <button
                      type="button"
                      className={btnPrimary}
                      disabled={!customTag.trim()}
                      onClick={() => { onSetList(customTag.trim()); setCustomTag(''); setListOpen(false); }}
                    >
                      Set
                    </button>
                  </div>
                </div>
              )}
            </div>
            <ActionRow icon={Download} label="Export chat" onClick={onExport} disabled={busy} />
            {isGroup && onManageGroup && (
              <ActionRow icon={Users} label="Manage group" onClick={onManageGroup} disabled={busy} />
            )}
            <ActionRow icon={Trash2} label="Clear chat" danger onClick={onClear} disabled={busy} />
            <ActionRow icon={Trash2} label="Delete chat" danger onClick={onDeleteChat} disabled={busy} />
          </div>

          {/* Members (groups) */}
          {isGroup && members.length > 0 && (
            <div className="border-b border-slate-100 px-4 py-3">
              <p className="text-[11px] font-bold uppercase tracking-wide text-slate-400">
                Members · {members.length}
              </p>
              <ul className="mt-2 space-y-1">
                {members.map((member) => {
                  const isSelf = String(member._id) === String(currentUserId);
                  const canRemove = !isSelf && Boolean(onUpdateMembers);
                  return (
                    <li key={member._id} className="flex items-center gap-2.5 rounded-lg px-1.5 py-1.5 hover:bg-slate-50">
                      <Avatar name={member.name} src={member.profilePhoto} size="h-8 w-8" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-semibold text-slate-800">
                          {member.name} {isSelf && <span className="text-slate-400">(you)</span>}
                        </p>
                        <p className="truncate text-[10px] text-slate-400">
                          {[member.role, member.designation].filter(Boolean).join(' · ')}
                        </p>
                      </div>
                      {member.role === 'admin' && (
                        <span className="rounded-full bg-amber-50 px-1.5 py-0.5 text-[9px] font-bold uppercase text-amber-700 ring-1 ring-amber-200">
                          Admin
                        </span>
                      )}
                      {canRemove && onUpdateMembers && (
                        <button
                          type="button"
                          onClick={() => removeMember(member)}
                          className="rounded-md p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                          title="Remove member"
                        >
                          <UserMinus size={14} />
                        </button>
                      )}
                    </li>
                  );
                })}
              </ul>
              {onUpdateMembers && users.length > 0 && (
                <div className="mt-2 flex gap-2">
                  <select className={inputClass} value={addMemberId} onChange={(e) => setAddMemberId(e.target.value)}>
                    <option value="">Add member…</option>
                    {users
                      .filter((u) => !members.some((m) => String(m._id) === String(u._id)))
                      .map((u) => (
                        <option key={u._id} value={u._id}>{u.name} · {u.role}</option>
                      ))}
                  </select>
                  <button type="button" className={btnGhost} onClick={addMember} disabled={!addMemberId}>
                    <UserPlus size={14} />
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Media / links / docs / starred tabs */}
          <div className="px-4 pt-3">
            <div className="flex gap-1 rounded-xl bg-slate-100 p-1">
              {[
                ['media', 'Media'],
                ['links', 'Links'],
                ['docs', 'Docs'],
                ['starred', 'Starred'],
              ].map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setTab(key)}
                  className={`flex-1 rounded-lg px-2 py-1.5 text-[11px] font-semibold transition ${
                    tab === key ? 'bg-white text-teal-700 shadow-sm' : 'text-slate-500 hover:text-slate-700'
                  }`}
                >
                  {label} {counts[key] ? `(${counts[key]})` : ''}
                </button>
              ))}
            </div>
          </div>

          <div className="px-4 py-3">
            {tab === 'media' && (
              mediaItems.length ? (
                <div className="grid grid-cols-3 gap-1.5">
                  {mediaItems.map((item) => {
                    const kind = mediaKind(item);
                    return (
                      <a
                        key={item._id}
                        href={item.mediaUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="relative grid aspect-square place-items-center overflow-hidden rounded-lg bg-slate-100"
                        title={item.mediaName || kind}
                      >
                        {kind === 'image' ? (
                          <img src={item.mediaUrl} alt={item.mediaName || 'shared media'} className="h-full w-full object-cover" loading="lazy" />
                        ) : kind === 'video' ? (
                          <video src={item.mediaUrl} className="h-full w-full object-cover" muted />
                        ) : (
                          <span className="grid place-items-center text-slate-400">
                            {kind === 'audio' ? <FileText size={20} /> : <FileText size={20} />}
                          </span>
                        )}
                        <span className="absolute bottom-1 left-1 rounded bg-black/50 px-1 text-[9px] font-semibold text-white">
                          {item.senderId?.name || 'Member'}
                        </span>
                      </a>
                    );
                  })}
                </div>
              ) : (
                <EmptyNote text="No photos, videos or voice notes yet." />
              )
            )}

            {tab === 'links' && (
              links.length ? (
                <ul className="space-y-2">
                  {links.map((link, index) => (
                    <li key={index}>
                      <a
                        href={link.url}
                        target="_blank"
                        rel="noreferrer"
                        className="flex items-start gap-2 rounded-lg border border-slate-200 px-2.5 py-2 text-xs text-teal-700 hover:bg-teal-50"
                      >
                        <Link2 size={13} className="mt-0.5 shrink-0" />
                        <span className="min-w-0">
                          <span className="block truncate font-medium">{link.url}</span>
                          <span className="block truncate text-[10px] text-slate-400">
                            {link.senderName} · {link.text?.slice(0, 60)}
                          </span>
                        </span>
                        <ArrowUpRight size={12} className="ml-auto mt-0.5 shrink-0 text-slate-300" />
                      </a>
                    </li>
                  ))}
                </ul>
              ) : (
                <EmptyNote text="No links shared yet." />
              )
            )}

            {tab === 'docs' && (
              docs.length ? (
                <ul className="space-y-2">
                  {docs.map((doc) => (
                    <li key={doc._id}>
                      <a
                        href={doc.mediaUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="flex items-center gap-2.5 rounded-lg border border-slate-200 px-2.5 py-2 text-xs hover:bg-slate-50"
                      >
                        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-rose-50 text-rose-500">
                          <FileText size={15} />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-semibold text-slate-700">{doc.name}</span>
                          <span className="block text-[10px] text-slate-400">{doc.senderName}</span>
                        </span>
                        <Download size={13} className="shrink-0 text-slate-300" />
                      </a>
                    </li>
                  ))}
                </ul>
              ) : (
                <EmptyNote text="No documents shared yet." />
              )
            )}

            {tab === 'starred' && (
              starred.length ? (
                <ul className="space-y-2">
                  {starred.map((message) => (
                    <li key={message._id} className="rounded-lg border border-slate-200 px-2.5 py-2">
                      <p className="flex items-center gap-1 text-[10px] font-semibold text-amber-600">
                        <Star size={10} fill="currentColor" /> {message.senderId?.name || 'Member'}
                      </p>
                      <p className="mt-0.5 line-clamp-3 text-xs text-slate-700">{starredText(message)}</p>
                    </li>
                  ))}
                </ul>
              ) : (
                <EmptyNote text="No starred messages yet. Star a message to find it here." />
              )
            )}
          </div>

          {isGroup && onExitGroup && (
            <div className="border-t border-slate-100 p-3">
              <button
                type="button"
                onClick={onExitGroup}
                disabled={busy}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-rose-600 px-3 py-2.5 text-xs font-bold text-white transition hover:bg-rose-500 disabled:opacity-50"
              >
                <LogOut size={14} /> Exit group
              </button>
            </div>
          )}
        </div>
      )}
    </aside>
  );
}

function EmptyNote({ text }) {
  return <p className="py-6 text-center text-xs text-slate-400">{text}</p>;
}
