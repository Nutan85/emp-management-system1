import { useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
import { api } from '../../api';
import { Alert, Badge, Field, Modal, PageHeader, Spinner, StatCard, btnGhost, btnPrimary, inputClass } from '../../components/ui';
import { prettyDate, todayInput } from '../../lib/format';

const COLUMNS = ['Pending', 'In-progress', 'Completed'];

const STATUS_TONE = {
  Pending: {
    border: 'border-l-orange-400',
    chip: 'bg-orange-50 text-orange-700 ring-orange-200',
    dot: 'bg-orange-400',
  },
  'In-progress': {
    border: 'border-l-amber-400',
    chip: 'bg-amber-50 text-amber-800 ring-amber-200',
    dot: 'bg-amber-400',
  },
  Completed: {
    border: 'border-l-emerald-500',
    chip: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
    dot: 'bg-emerald-500',
  },
};

const FILTERS = {
  All: () => true,
  Pending: (task) => task.status === 'Pending',
  'In-progress': (task) => task.status === 'In-progress',
  Completed: (task) => task.status === 'Completed',
};

function assignerOf(task) {
  return task.assignedByName || task.assignedBy?.name || 'KP Administration';
}

export default function AdminTasks() {
  const [data, setData] = useState(null);
  const [priority, setPriority] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');
  const [employees, setEmployees] = useState([]);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState('');
  const [form, setForm] = useState({ title: '', detail: '', priority: 'Urgent', employeeId: '', dueDate: todayInput() });

  async function load(nextPriority = priority) {
    try {
      setData(await api(`/tasks?priority=${encodeURIComponent(nextPriority)}`));
    } catch (err) {
      setError(err.message);
    }
  }

  useEffect(() => {
    load();
    api('/employees?role=employee').then((result) => setEmployees(result.employees)).catch(() => {});
  }, []);

  async function create(event) {
    event.preventDefault();
    try {
      await api('/tasks', { method: 'POST', body: form });
      setOpen(false);
      setForm({ title: '', detail: '', priority: 'Normal', employeeId: '', dueDate: todayInput() });
      load();
    } catch (err) {
      setError(err.message);
    }
  }

  async function move(task, status) {
    await api(`/tasks/${task._id}`, { method: 'PATCH', body: { status } });
    load();
  }

  async function remove(task) {
    if (!window.confirm('Delete this task?')) return;
    await api(`/tasks/${task._id}`, { method: 'DELETE' });
    load();
  }

  function toggleUrgent() {
    const next = priority === 'Urgent' ? 'All' : 'Urgent';
    setPriority(next);
    load(next);
  }

  const tasks = data?.tasks || [];
  const visible = tasks.filter(FILTERS[statusFilter]);

  return (
    <div>
      <PageHeader
        eyebrow="Work"
        title="Task Management"
        subtitle="Assign shop-floor and office work, then track it from pending to completed."
        actions={
          <>
            <button type="button" className={priority === 'Urgent' ? btnPrimary : btnGhost} onClick={toggleUrgent}>
              Urgent
            </button>
            <button type="button" className={btnPrimary} onClick={() => setOpen(true)}><Plus size={16} /> Add New Task</button>
          </>
        }
      />
      <Alert>{error}</Alert>
      {!data ? (
        <Spinner />
      ) : (
        <>
          <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              label="Total"
              value={data.summary.total}
              hint="All assigned work"
              active={statusFilter === 'All'}
              onClick={() => setStatusFilter('All')}
            />
            <StatCard
              label="Pending"
              value={data.summary.pending}
              accent="text-orange-700 bg-orange-50"
              active={statusFilter === 'Pending'}
              onClick={() => setStatusFilter('Pending')}
            />
            <StatCard
              label="In-Progress"
              value={data.summary.inProgress}
              accent="text-amber-700 bg-amber-50"
              active={statusFilter === 'In-progress'}
              onClick={() => setStatusFilter('In-progress')}
            />
            <StatCard
              label="Completed"
              value={data.summary.completed}
              accent="text-emerald-700 bg-emerald-50"
              active={statusFilter === 'Completed'}
              onClick={() => setStatusFilter('Completed')}
            />
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Showing {statusFilter === 'All' ? 'all statuses' : statusFilter} · {visible.length} task{visible.length === 1 ? '' : 's'}
            </p>
            {statusFilter !== 'All' && (
              <button type="button" className="text-xs font-semibold text-teal-700" onClick={() => setStatusFilter('All')}>
                Clear filter
              </button>
            )}
          </div>

          {statusFilter === 'All' ? (
            <div className="mt-3 grid gap-4 lg:grid-cols-3">
              {COLUMNS.map((column) => {
                const tone = STATUS_TONE[column];
                const columnTasks = tasks.filter((task) => task.status === column);
                return (
                  <section key={column} className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3">
                    <h2 className="flex items-center gap-2 px-2 py-2 text-sm font-semibold text-slate-700">
                      <span className={`h-2 w-2 rounded-full ${tone.dot}`} />
                      {column}
                      <span className="text-xs font-normal text-slate-400">({columnTasks.length})</span>
                    </h2>
                    <div className="space-y-3">
                      {columnTasks.map((task) => (
                        <TaskCard key={task._id} task={task} onMove={move} onRemove={remove} />
                      ))}
                      {columnTasks.length === 0 && (
                        <p className="px-2 py-4 text-xs text-slate-400">No tasks in this column.</p>
                      )}
                    </div>
                  </section>
                );
              })}
            </div>
          ) : (
            <div className="mt-3 grid gap-4 sm:grid-cols-2">
              {visible.map((task) => (
                <TaskCard key={task._id} task={task} onMove={move} onRemove={remove} />
              ))}
              {visible.length === 0 && (
                <p className="rounded-2xl border border-dashed border-slate-200 bg-white px-4 py-8 text-sm text-slate-400 sm:col-span-2">
                  No {statusFilter.toLowerCase()} tasks.
                </p>
              )}
            </div>
          )}
        </>
      )}
      {open && (
        <Modal title="Add New Task" onClose={() => setOpen(false)}>
          <form onSubmit={create} className="space-y-4">
            <Field label="Title"><input className={inputClass} required value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} /></Field>
            <Field label="Detail"><textarea className={inputClass} rows={3} value={form.detail} onChange={(event) => setForm({ ...form, detail: event.target.value })} /></Field>
            <Field label="Employee">
              <select className={inputClass} required value={form.employeeId} onChange={(event) => setForm({ ...form, employeeId: event.target.value })}>
                <option value="">Select employee</option>
                {employees.map((employee) => (
                  <option key={employee._id} value={employee._id}>{employee.name} · {employee.employeeId}</option>
                ))}
              </select>
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Priority">
                <select className={inputClass} value={form.priority} onChange={(event) => setForm({ ...form, priority: event.target.value })}>
                  {['Urgent', 'Normal', 'Low'].map((item) => <option key={item}>{item}</option>)}
                </select>
              </Field>
              <Field label="Due date"><input type="date" className={inputClass} required value={form.dueDate} onChange={(event) => setForm({ ...form, dueDate: event.target.value })} /></Field>
            </div>
            <button className={btnPrimary} type="submit">Create task</button>
          </form>
        </Modal>
      )}
    </div>
  );
}

function TaskCard({ task, onMove, onRemove }) {
  const tone = STATUS_TONE[task.status] || STATUS_TONE.Pending;
  return (
    <article className={`rounded-2xl border border-slate-200 border-l-4 bg-white p-4 shadow-sm ${tone.border}`}>
      <div className="flex items-start justify-between gap-2">
        <h3 className="font-semibold text-slate-900">{task.title}</h3>
        <Badge value={task.priority} />
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <span className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${tone.chip}`}>
          {task.status}
        </span>
      </div>
      <p className="mt-2 text-sm text-slate-500">{task.detail}</p>
      <p className="mt-3 text-xs text-slate-400">
        {task.employeeId?.name} · Assigned: {prettyDate(task.assignedDate || task.createdAt)} · Due: {prettyDate(task.dueDate)}
      </p>
      {task.targetDate && (
        <p className="mt-1 rounded-lg bg-amber-50 px-2 py-1 text-xs font-medium text-amber-800">
          Employee extended target: {prettyDate(task.targetDate)}
        </p>
      )}
      <p className="mt-1 text-xs text-slate-400">Assigned by {assignerOf(task)}</p>
      {task.pendingReason && (
        <div className="mt-3 rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-800">
          <span className="font-semibold">Employee remark: </span>{task.pendingReason}
          {task.pendingReasonAt && <span className="ml-1 text-amber-600">· {prettyDate(task.pendingReasonAt)}</span>}
        </div>
      )}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <select className={inputClass} value={task.status} onChange={(event) => onMove(task, event.target.value)}>
          {COLUMNS.map((status) => <option key={status}>{status}</option>)}
        </select>
        <button type="button" className="text-xs font-semibold text-rose-600" onClick={() => onRemove(task)}>Delete</button>
      </div>
    </article>
  );
}
