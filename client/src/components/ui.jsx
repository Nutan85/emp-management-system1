import { Link } from 'react-router-dom';
import { ArrowUpRight, X } from 'lucide-react';

export const inputClass =
  'w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none transition focus:border-teal-600 focus:ring-4 focus:ring-teal-600/10';
export const labelClass = 'mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500';
export const btnPrimary =
  'inline-flex items-center justify-center gap-2 rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-60';
export const btnGhost =
  'inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-60';
export const btnDanger =
  'inline-flex items-center justify-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm font-medium text-rose-700 hover:bg-rose-100';

export function Badge({ value }) {
  const tone = {
    Active: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
    Pending: 'bg-amber-50 text-amber-800 ring-amber-200',
    Inactive: 'bg-slate-100 text-slate-600 ring-slate-200',
    Present: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
    Absent: 'bg-rose-50 text-rose-700 ring-rose-200',
    'Half Day': 'bg-amber-50 text-amber-800 ring-amber-200',
    'Late Commers': 'bg-orange-50 text-orange-700 ring-orange-200',
    'On Leave': 'bg-sky-50 text-sky-700 ring-sky-200',
    Approved: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
    Rejected: 'bg-rose-50 text-rose-700 ring-rose-200',
    Marked: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
    Granted: 'bg-sky-50 text-sky-700 ring-sky-200',
    Urgent: 'bg-rose-50 text-rose-700 ring-rose-200',
    Normal: 'bg-slate-100 text-slate-700 ring-slate-200',
    Low: 'bg-violet-50 text-violet-700 ring-violet-200',
    Completed: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
    'In-progress': 'bg-amber-50 text-amber-800 ring-amber-200',
    Paid: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
    Processing: 'bg-sky-50 text-sky-700 ring-sky-200',
    Uploaded: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
    'Not uploaded': 'bg-slate-100 text-slate-600 ring-slate-200',
    Submitted: 'bg-amber-50 text-amber-800 ring-amber-200',
    Reviewed: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  }[value] || 'bg-slate-100 text-slate-700 ring-slate-200';
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${tone}`}>
      {value}
    </span>
  );
}

export function Alert({ children, tone = 'error' }) {
  if (!children) return null;
  const styles = {
    ok: 'bg-emerald-50 text-emerald-800',
    warn: 'bg-amber-50 text-amber-900',
    error: 'bg-rose-50 text-rose-700',
  }[tone] || 'bg-rose-50 text-rose-700';
  return <div className={`rounded-xl px-4 py-3 text-sm ${styles}`}>{children}</div>;
}

export function PageHeader({ eyebrow, title, subtitle, actions }) {
  return (
    <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div>
        {eyebrow && <p className="text-xs font-semibold uppercase tracking-[0.16em] text-teal-700">{eyebrow}</p>}
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">{title}</h1>
        {subtitle && <p className="mt-1 max-w-2xl text-sm text-slate-500">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Modal({ title, onClose, children, wide, xl }) {
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center p-3 sm:items-center" onMouseDown={onClose}>
      <div className="absolute inset-0 bg-slate-950/50 backdrop-blur-sm" />
      <div
        className={`relative max-h-[92vh] w-full overflow-y-auto rounded-2xl bg-white shadow-2xl ${xl ? 'max-w-[min(1320px,96vw)]' : wide ? 'max-w-3xl' : 'max-w-lg'}`}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <h2 className="text-lg font-semibold text-slate-900">{title}</h2>
          <button type="button" onClick={onClose} className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100" aria-label="Close">
            <X size={18} />
          </button>
        </div>
        <div className="p-5">{children}</div>
      </div>
    </div>
  );
}

export function StatCard({ label, value, hint, icon: Icon, accent = 'text-teal-700 bg-teal-50', onClick, to, active = false }) {
  const interactive = Boolean(to || onClick);
  const Tag = to ? Link : onClick ? 'button' : 'div';
  return (
    <Tag
      to={to}
      type={!to && onClick ? 'button' : undefined}
      onClick={onClick}
      aria-pressed={interactive ? active : undefined}
      className={`relative rounded-2xl border bg-white p-5 text-left shadow-sm transition ${
        active ? 'border-teal-500 ring-2 ring-teal-500/15' : 'border-slate-200/80'
      } ${interactive ? 'group cursor-pointer hover:shadow-md hover:border-emerald-500/40' : ''}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm font-medium text-slate-500">{label}</p>
          <p className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">{value}</p>
          {hint && <p className="mt-1 text-xs text-slate-400">{hint}</p>}
        </div>
        {Icon && (
          <div className={`rounded-xl p-2.5 ${accent}`}>
            <Icon size={18} />
          </div>
        )}
      </div>
      {interactive && (
        <ArrowUpRight size={14} className="absolute bottom-4 right-4 text-slate-300 transition group-hover:text-teal-600" />
      )}
    </Tag>
  );
}

export function Avatar({ name, src, size = 'h-11 w-11' }) {
  const color = ['bg-teal-700', 'bg-indigo-700', 'bg-amber-700', 'bg-rose-700', 'bg-sky-700', 'bg-violet-700'][
    [...(name || 'K')].reduce((sum, char) => sum + char.charCodeAt(0), 0) % 6
  ];
  const letters = (name || '?')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toUpperCase();
  if (src) {
    return (
      <img
        src={src}
        alt={name ? `${name}'s profile photo` : 'Profile photo'}
        className={`${size} shrink-0 rounded-full object-cover ring-1 ring-slate-200`}
      />
    );
  }
  return (
    <div className={`${size} ${color} grid shrink-0 place-items-center rounded-full text-sm font-semibold text-white`}>
      {letters}
    </div>
  );
}

export function Spinner() {
  return (
    <div className="grid min-h-[40vh] place-items-center">
      <div className="h-9 w-9 animate-spin rounded-full border-2 border-slate-200 border-t-teal-700" />
    </div>
  );
}

export function Field({ label, children }) {
  return (
    <label className="block">
      <span className={labelClass}>{label}</span>
      {children}
    </label>
  );
}
