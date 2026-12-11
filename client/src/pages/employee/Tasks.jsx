import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarDays, FileText, UserRound } from 'lucide-react';
import { api } from '../../api';
import { Badge, PageHeader, Spinner, StatCard, btnGhost, inputClass } from '../../components/ui';
import { prettyDate } from '../../lib/format';

const FILTERS = [
  ['All', 'All'],
  ['Pending', 'Pending'],
  ['In-progress', 'In-Progress'],
  ['Completed', 'Completed'],
];

function assignerOf(task) {
  return (
    task.assignedByName ||
    task.assignedBy?.name ||
    (task.assignedByRole === 'Manager' || task.assignedBy?.role === 'manager' ? 'Reporting manager' : 'KP Admin')
  );
}

export default function EmployeeTasks() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState('All');

  async function load() {
    try {
      setData(await api('/tasks'));
    } catch (err) {
      setError(err.message);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function update(task, body) {
    await api(`/tasks/${task._id}`, { method: 'PATCH', body });
    load();
  }

  const counts = useMemo(() => {
    const tasks = data?.tasks || [];
    return {
      All: tasks.length,
      Pending: tasks.filter((task) => task.status === 'Pending').length,
      'In-progress': tasks.filter((task) => task.status === 'In-progress').length,
      Completed: tasks.filter((task) => task.status === 'Completed').length,
    };
  }, [data]);

  if (error) return <p className="text-sm text-rose-600">{error}</p>;
  if (!data) return <Spinner />;

  const visible = filter === 'All' ? data.tasks : data.tasks.filter((task) => task.status === filter);

  return (
    <div>
      <PageHeader eyebrow="Assigned work" title="My Tasks" subtitle="Update status as you move work from pending to completed." />
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex items-start gap-3">
          <div className="rounded-xl bg-teal-50 p-2.5 text-teal-700"><FileText size={18} /></div>
          <div>
            <p className="font-semibold text-slate-900">Done for the day?</p>
            <p className="text-sm text-slate-500">Send your daily work update to your reporting manager and admin.</p>
          </div>
        </div>
        <Link to="/employee/daily-work" className="rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-800">
          Submit daily work
        </Link>
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Pending" value={data.summary.pending} />
        <StatCard label="In-Progress" value={data.summary.inProgress} />
        <StatCard label="Completed" value={data.summary.completed} />
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        {FILTERS.map(([value, label]) => (
          <button
            key={value}
            type="button"
            onClick={() => setFilter(value)}
            className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${
              filter === value
                ? 'border-teal-700 bg-teal-700 text-white shadow-sm'
                : 'border-slate-200 bg-white text-slate-600 hover:border-teal-300 hover:text-teal-700'
            }`}
          >
            {label}
            <span className={`rounded-full px-1.5 py-0.5 text-[10px] ${filter === value ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-500'}`}>
              {counts[value]}
            </span>
          </button>
        ))}
      </div>

      <div className="mt-4 space-y-3">
        {visible.map((task) => (
          <TaskCard key={task._id} task={task} onUpdate={update} />
        ))}
        {visible.length === 0 && (
          <p className="rounded-2xl border border-dashed border-slate-200 bg-white px-4 py-8 text-sm text-slate-400">
            {data.tasks.length ? `No ${filter.toLowerCase()} tasks.` : 'No tasks assigned.'}
          </p>
        )}
      </div>
    </div>
  );
}

function TaskCard({ task, onUpdate }) {
  const [status, setStatus] = useState(task.status);
  const [reason, setReason] = useState(task.pendingReason || '');
  const [targetDate, setTargetDate] = useState(task.targetDate ? String(task.targetDate).slice(0, 10) : '');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setStatus(task.status);
    setReason(task.pendingReason || '');
    setTargetDate(task.targetDate ? String(task.targetDate).slice(0, 10) : '');
  }, [task.status, task.pendingReason, task.targetDate]);

  async function changeStatus(next) {
    setStatus(next);
    await onUpdate(task, { status: next });
  }

  async function saveReason() {
    setSaving(true);
    try {
      await onUpdate(task, { status, pendingReason: reason, targetDate: targetDate || null });
    } finally {
      setSaving(false);
    }
  }

  return (
    <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="font-semibold">{task.title}</h2>
          <p className="mt-1 text-sm text-slate-500">{task.detail}</p>
          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
            <span className="inline-flex items-center gap-1.5">
              <CalendarDays size={13} className="text-teal-700" />
              Assigned {prettyDate(task.createdAt)}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <CalendarDays size={13} className="text-rose-600" />
              Due {prettyDate(task.dueDate)}
            </span>
            {task.targetDate && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2 py-0.5 text-amber-800">
                <CalendarDays size={12} />
                Extended target {prettyDate(task.targetDate)}
              </span>
            )}
            <span className="inline-flex items-center gap-1.5">
              <UserRound size={13} className="text-slate-500" />
              Assigned by <span className="font-semibold text-slate-700">{assignerOf(task)}</span>
            </span>
          </div>
        </div>
        <Badge value={task.priority} />
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <select className={`${inputClass} max-w-xs`} value={status} onChange={(event) => changeStatus(event.target.value)}>
          {['Pending', 'In-progress', 'Completed'].map((value) => <option key={value}>{value}</option>)}
        </select>
        <Badge value={status} />
      </div>

      {status === 'Pending' && (
        <div className="mt-4 rounded-xl bg-amber-50/60 p-3 ring-1 ring-inset ring-amber-100">
          <label className="block text-xs font-semibold uppercase tracking-wide text-amber-800">
            Pending reason / remark
          </label>
          <textarea
            className={`${inputClass} mt-2`}
            rows={2}
            maxLength={600}
            placeholder="Tell your manager and admin why this task is pending"
            value={reason}
            onChange={(event) => setReason(event.target.value)}
          />
          <div className="mt-3 grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
            <label className="block">
              <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-amber-800">
                Proposed / extended target date
              </span>
              <input
                type="date"
                className={inputClass}
                value={targetDate}
                onChange={(event) => setTargetDate(event.target.value)}
              />
            </label>
            <button type="button" className={btnGhost} onClick={saveReason} disabled={saving}>
              {saving ? 'Saving…' : 'Save remark & date'}
            </button>
          </div>
          <p className="mt-2 text-[11px] text-amber-700">
            {task.pendingReasonAt ? `Last updated ${prettyDate(task.pendingReasonAt)}` : 'Visible to you, your manager and admin.'}
            {task.pendingReasonAt && task.targetDate ? ' · Extended date visible to manager and admin.' : ''}
          </p>
        </div>
      )}

      {status !== 'Pending' && task.pendingReason && (
        <p className="mt-3 rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-600">
          <span className="font-semibold text-slate-700">Pending remark: </span>
          {task.pendingReason}
          {task.targetDate ? <span className="ml-2 text-amber-700">· Extended target {prettyDate(task.targetDate)}</span> : null}
        </p>
      )}
    </article>
  );
}
