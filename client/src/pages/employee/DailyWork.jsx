import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../api';
import {
  Alert,
  Badge,
  Field,
  PageHeader,
  Spinner,
  StatCard,
  btnGhost,
  btnPrimary,
  inputClass,
} from '../../components/ui';
import { prettyDate, todayInput } from '../../lib/format';

const EMPTY = {
  date: todayInput(),
  summary: '',
  tasksWorkedOn: '',
  hoursSpent: '',
  blockers: '',
  nextPlan: '',
};

export default function EmployeeDailyWork() {
  const [data, setData] = useState(null);
  const [form, setForm] = useState(EMPTY);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  async function load() {
    try {
      setData(await api('/daily-work'));
    } catch (err) {
      setError(err.message);
    }
  }

  useEffect(() => {
    load();
  }, []);

  function edit(entry) {
    setForm({
      date: entry.date,
      summary: entry.summary,
      tasksWorkedOn: entry.tasksWorkedOn || '',
      hoursSpent: entry.hoursSpent ? String(entry.hoursSpent) : '',
      blockers: entry.blockers || '',
      nextPlan: entry.nextPlan || '',
    });
    setNotice('');
    setError('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const result = await api('/daily-work', { method: 'POST', body: form });
      setNotice(result.updated ? 'Daily work updated.' : 'Daily work submitted.');
      setForm({ ...EMPTY, date: form.date });
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  const entries = data?.dailyWorks || [];
  const todayEntry = entries.find((entry) => entry.date === form.date);

  return (
    <div>
      <PageHeader
        eyebrow="Daily report"
        title="Daily Work"
        subtitle="Send your end-of-day update to your reporting manager and admin. One submission per date; you can edit it until it is reviewed."
      />

      <div className="grid gap-4 lg:grid-cols-3">
        <form onSubmit={submit} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-2">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Date">
              <input
                type="date"
                className={inputClass}
                required
                max={todayInput()}
                value={form.date}
                onChange={(event) => setForm({ ...form, date: event.target.value })}
              />
            </Field>
            <Field label="Hours spent">
              <input
                type="number"
                min="0"
                max="24"
                step="0.5"
                required
                className={inputClass}
                placeholder="e.g. 8"
                value={form.hoursSpent}
                onChange={(event) => setForm({ ...form, hoursSpent: event.target.value })}
              />
            </Field>
          </div>
          <Field label="Work completed today">
            <textarea
              className={inputClass}
              rows={4}
              required
              placeholder="What did you finish today?"
              value={form.summary}
              onChange={(event) => setForm({ ...form, summary: event.target.value })}
            />
          </Field>
          <Field label="Tasks worked on (optional)">
            <textarea
              className={inputClass}
              rows={3}
              placeholder="One task per line"
              value={form.tasksWorkedOn}
              onChange={(event) => setForm({ ...form, tasksWorkedOn: event.target.value })}
            />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Blockers (optional)">
              <textarea
                className={inputClass}
                rows={3}
                placeholder="Anything holding you up?"
                value={form.blockers}
                onChange={(event) => setForm({ ...form, blockers: event.target.value })}
              />
            </Field>
            <Field label="Tomorrow's plan (optional)">
              <textarea
                className={inputClass}
                rows={3}
                placeholder="What you will pick up next"
                value={form.nextPlan}
                onChange={(event) => setForm({ ...form, nextPlan: event.target.value })}
              />
            </Field>
          </div>
          {todayEntry?.status === 'reviewed' && (
            <Alert tone="warn">This date is already reviewed, so it can no longer be edited.</Alert>
          )}
          <Alert>{error}</Alert>
          {notice && <Alert tone="ok">{notice}</Alert>}
          <div className="flex justify-end gap-2">
            <button type="button" className={btnGhost} onClick={() => { setForm(EMPTY); setError(''); setNotice(''); }}>
              Reset
            </button>
            <button className={btnPrimary} type="submit" disabled={busy || todayEntry?.status === 'reviewed'}>
              {busy ? 'Saving…' : todayEntry ? 'Update daily work' : 'Submit daily work'}
            </button>
          </div>
        </form>

        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-3 lg:grid-cols-1">
            <StatCard label="Submitted" value={data?.summary.total ?? 0} hint="Total daily reports" />
            <StatCard label="Awaiting review" value={data?.summary.submitted ?? 0} accent="text-amber-700 bg-amber-50" />
            <StatCard label="Reviewed" value={data?.summary.reviewed ?? 0} accent="text-emerald-700 bg-emerald-50" />
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-sm text-slate-500">Your assigned tasks are the easiest place to start.</p>
            <Link to="/employee/tasks" className="mt-3 inline-block text-sm font-semibold text-teal-700">Open my tasks</Link>
          </div>
        </div>
      </div>

      <h2 className="mt-8 text-lg font-semibold text-slate-900">Submitted daily work</h2>
      {!data ? (
        <Spinner />
      ) : (
        <div className="mt-3 space-y-3">
          {entries.map((entry) => (
            <article key={entry._id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="font-semibold">{prettyDate(entry.date)}</p>
                  <p className="text-xs text-slate-400">
                    {entry.hoursSpent ? `${entry.hoursSpent}h logged` : 'No hours logged'}
                    {entry.managerId?.name ? ` · Reporting manager: ${entry.managerId.name}` : ''}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge value={entry.status === 'reviewed' ? 'Reviewed' : 'Submitted'} />
                  {entry.status !== 'reviewed' && (
                    <button type="button" className={btnGhost} onClick={() => edit(entry)}>Edit</button>
                  )}
                </div>
              </div>
              <p className="mt-3 whitespace-pre-line text-sm text-slate-700">{entry.summary}</p>
              {entry.tasksWorkedOn && (
                <p className="mt-3 whitespace-pre-line text-sm text-slate-500">
                  <span className="font-semibold text-slate-700">Tasks: </span>
                  {entry.tasksWorkedOn}
                </p>
              )}
              {entry.blockers && (
                <p className="mt-2 whitespace-pre-line text-sm text-slate-500">
                  <span className="font-semibold text-slate-700">Blockers: </span>
                  {entry.blockers}
                </p>
              )}
              {entry.nextPlan && (
                <p className="mt-2 whitespace-pre-line text-sm text-slate-500">
                  <span className="font-semibold text-slate-700">Next plan: </span>
                  {entry.nextPlan}
                </p>
              )}
              {(entry.managerRemark || entry.adminRemark) && (
                <div className="mt-4 space-y-2 rounded-xl bg-slate-50 p-3 text-sm">
                  {entry.managerRemark && (
                    <p>
                      <span className="font-semibold text-teal-700">Manager remark: </span>
                      {entry.managerRemark}
                    </p>
                  )}
                  {entry.adminRemark && (
                    <p>
                      <span className="font-semibold text-teal-700">Admin remark: </span>
                      {entry.adminRemark}
                    </p>
                  )}
                  {entry.reviewedBy?.name && (
                    <p className="text-xs text-slate-400">Reviewed by {entry.reviewedBy.name}</p>
                  )}
                </div>
              )}
            </article>
          ))}
          {entries.length === 0 && <p className="text-sm text-slate-400">No daily work submitted yet.</p>}
        </div>
      )}
    </div>
  );
}
