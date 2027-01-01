import { useEffect, useState } from 'react';
import { CalendarClock, CheckCircle2, Send, ShieldCheck, XCircle } from 'lucide-react';
import { api } from '../api';
import { Alert, Badge, Field, Spinner, btnGhost, btnPrimary, inputClass } from './ui';
import { prettyDate, todayInput } from '../lib/format';
import { useAuth } from '../context/AuthContext';

const STATUS_FILTERS = ['All', 'Pending', 'Marked', 'Granted', 'Completed', 'Rejected'];

const toInputTime = (value) => {
  const match = String(value || '').match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (!match) return '';
  let hours = Number(match[1]) % 12;
  if (match[3].toUpperCase() === 'PM') hours += 12;
  return `${String(hours).padStart(2, '0')}:${match[2]}`;
};

const toDisplayTime = (value) => {
  if (!value) return '';
  const [hours, minutes] = value.split(':').map(Number);
  const suffix = hours >= 12 ? 'PM' : 'AM';
  return `${String(hours % 12 || 12).padStart(2, '0')}:${String(minutes).padStart(2, '0')} ${suffix}`;
};

const actionBtn =
  'inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50';

export default function RegularizationPanel({ admin = false, reviewer = false }) {
  const { user } = useAuth();
  const canReview = admin || reviewer;
  const selfId = String(user?._id || user?.id || '');
  const [requests, setRequests] = useState(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState('');
  const [filter, setFilter] = useState('All');
  const [form, setForm] = useState({ date: todayInput(), punchInTime: '', punchOutTime: '', reason: '' });
  const [decision, setDecision] = useState(null);

  async function load() {
    try {
      const data = await api('/regularizations');
      setRequests(data.requests || []);
    } catch (err) {
      setError(err.message);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function submitRequest(event) {
    event.preventDefault();
    setBusy('submit');
    setError('');
    setMessage('');
    try {
      await api('/regularizations', {
        method: 'POST',
        body: {
          date: form.date,
          punchInTime: toDisplayTime(form.punchInTime),
          punchOutTime: toDisplayTime(form.punchOutTime),
          reason: form.reason.trim(),
        },
      });
      setForm({ date: todayInput(), punchInTime: '', punchOutTime: '', reason: '' });
      setMessage('Regularization request submitted. An admin will review it.');
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy('');
    }
  }

  async function selfMark(request) {
    if (!window.confirm(`Mark attendance for ${prettyDate(request.date)} with the requested punch times?`)) return;
    setBusy(request._id);
    setError('');
    setMessage('');
    try {
      const data = await api(`/regularizations/${request._id}/self-mark`, { method: 'POST', body: {} });
      setMessage(data.message || 'Attendance marked.');
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy('');
    }
  }

  function openDecision(request, action) {
    setDecision({
      request,
      action,
      punchInTime: toInputTime(request.requestedPunchInTime),
      punchOutTime: toInputTime(request.requestedPunchOutTime),
      status: 'Present',
      remark: '',
    });
    setError('');
    setMessage('');
  }

  async function submitDecision(event) {
    event.preventDefault();
    setBusy('decision');
    setError('');
    setMessage('');
    try {
      const body =
        decision.action === 'mark'
          ? {
              action: 'mark',
              punchInTime: toDisplayTime(decision.punchInTime),
              punchOutTime: toDisplayTime(decision.punchOutTime),
              status: decision.status,
              remark: decision.remark.trim(),
            }
          : { action: decision.action, remark: decision.remark.trim() };
      await api(`/regularizations/${decision.request._id}/decision`, { method: 'POST', body });
      setMessage(
        decision.action === 'mark'
          ? 'Attendance marked for the requested date.'
          : decision.action === 'grant'
            ? 'Attendance marking access granted to the employee.'
            : 'Regularization request rejected.',
      );
      setDecision(null);
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy('');
    }
  }

  if (!requests) return <Spinner />;

  const visible = filter === 'All' ? requests : requests.filter((request) => request.status === filter);
  const pendingCount = requests.filter((request) => request.status === 'Pending').length;

  return (
    <div className="space-y-4">
      <Alert>{error}</Alert>
      {message && (
        <div className="rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{message}</div>
      )}

      {!admin && (
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-start gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-teal-50 text-teal-700">
              <CalendarClock size={18} />
            </span>
            <div>
              <h2 className="font-semibold text-slate-900">Missed punch / attendance regularization</h2>
              <p className="mt-1 text-sm text-slate-500">
                Forgot to punch in/out or your attendance is missing a time? Request a correction for the date.
                Admin can mark it directly or grant you access to mark it yourself.
              </p>
            </div>
          </div>
          <form onSubmit={submitRequest} className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Field label="Date">
              <input
                type="date"
                className={inputClass}
                value={form.date}
                max={todayInput()}
                onChange={(event) => setForm({ ...form, date: event.target.value })}
                required
              />
            </Field>
            <Field label="Requested punch in">
              <input
                type="time"
                className={inputClass}
                value={form.punchInTime}
                onChange={(event) => setForm({ ...form, punchInTime: event.target.value })}
              />
            </Field>
            <Field label="Requested punch out">
              <input
                type="time"
                className={inputClass}
                value={form.punchOutTime}
                onChange={(event) => setForm({ ...form, punchOutTime: event.target.value })}
              />
            </Field>
            <Field label="Reason / note">
              <input
                className={inputClass}
                value={form.reason}
                placeholder="e.g. Forgot to punch out"
                onChange={(event) => setForm({ ...form, reason: event.target.value })}
                required
              />
            </Field>
            <div className="sm:col-span-2 lg:col-span-4">
              <button type="submit" className={btnPrimary} disabled={busy === 'submit'}>
                <Send size={15} /> {busy === 'submit' ? 'Submitting…' : 'Submit regularization request'}
              </button>
            </div>
          </form>
        </section>
      )}

      {canReview && (
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-teal-50 text-teal-700">
                <ShieldCheck size={18} />
              </span>
              <div>
                <h2 className="font-semibold text-slate-900">Attendance regularization requests</h2>
                <p className="mt-1 text-sm text-slate-500">
                  Mark attendance directly for the requested date, grant the employee self-marking access, or reject with a note.
                </p>
              </div>
            </div>
            <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800">
              {pendingCount} pending
            </span>
          </div>

          <div className="mt-4 flex flex-wrap gap-2">
            {STATUS_FILTERS.map((value) => (
              <button
                key={value}
                type="button"
                onClick={() => setFilter(value)}
                className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
                  filter === value
                    ? 'border-teal-700 bg-teal-700 text-white'
                    : 'border-slate-200 bg-white text-slate-600 hover:border-teal-300'
                }`}
              >
                {value}
              </button>
            ))}
          </div>

          {decision && (
            <form onSubmit={submitDecision} className="mt-4 rounded-xl border border-teal-200 bg-teal-50/40 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-semibold text-slate-900">
                  {decision.action === 'mark'
                    ? 'Mark attendance'
                    : decision.action === 'grant'
                      ? 'Grant self-marking access'
                      : 'Reject request'}{' '}
                  · {decision.request.employeeId?.name} · {prettyDate(decision.request.date)}
                </p>
                <button type="button" className="text-xs font-semibold text-slate-500" onClick={() => setDecision(null)}>
                  Cancel
                </button>
              </div>
              <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {decision.action === 'mark' && (
                  <>
                    <Field label="Punch in">
                      <input
                        type="time"
                        className={inputClass}
                        value={decision.punchInTime}
                        onChange={(event) => setDecision({ ...decision, punchInTime: event.target.value })}
                      />
                    </Field>
                    <Field label="Punch out">
                      <input
                        type="time"
                        className={inputClass}
                        value={decision.punchOutTime}
                        onChange={(event) => setDecision({ ...decision, punchOutTime: event.target.value })}
                      />
                    </Field>
                    <Field label="Attendance status">
                      <select
                        className={inputClass}
                        value={decision.status}
                        onChange={(event) => setDecision({ ...decision, status: event.target.value })}
                      >
                        {['Present', 'Late Commers', 'Half Day', 'Absent', 'On Leave'].map((value) => (
                          <option key={value} value={value}>{value}</option>
                        ))}
                      </select>
                    </Field>
                  </>
                )}
                <Field label={decision.action === 'reject' ? 'Rejection reason (required)' : 'Note (optional)'}>
                  <input
                    className={inputClass}
                    value={decision.remark}
                    required={decision.action === 'reject'}
                    placeholder={
                      decision.action === 'reject'
                        ? 'Explain why this request cannot be approved'
                        : 'Shown to the employee'
                    }
                    onChange={(event) => setDecision({ ...decision, remark: event.target.value })}
                  />
                </Field>
              </div>
              <div className="mt-3 flex justify-end">
                <button type="submit" className={btnPrimary} disabled={busy === 'decision'}>
                  {busy === 'decision'
                    ? 'Saving…'
                    : decision.action === 'mark'
                      ? 'Mark attendance'
                      : decision.action === 'grant'
                        ? 'Grant access'
                        : 'Reject request'}
                </button>
              </div>
            </form>
          )}
        </section>
      )}

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="min-w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
              <tr>
                {[
                  ...(canReview ? ['Employee'] : []),
                  'Date',
                  'Requested',
                  'Reason',
                  'Status',
                  'Admin note / resolution',
                  'Action',
                ].map((heading) => (
                  <th key={heading} className="px-4 py-3 font-semibold">{heading}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {visible.map((request) => (
                <tr key={request._id} className="border-t border-slate-100 align-top">
                  {canReview && (
                    <td className="px-4 py-3">
                      <p className="font-medium">{request.employeeId?.name}</p>
                      <p className="text-xs text-slate-400">
                        {request.employeeId?.employeeCode || request.employeeId?.employeeId}
                      </p>
                    </td>
                  )}
                  <td className="whitespace-nowrap px-4 py-3">{prettyDate(request.date)}</td>
                  <td className="whitespace-nowrap px-4 py-3 text-slate-600">
                    {request.requestedPunchInTime || '—'} → {request.requestedPunchOutTime || '—'}
                  </td>
                  <td className="max-w-xs px-4 py-3 text-slate-600">{request.reason}</td>
                  <td className="px-4 py-3"><Badge value={request.status} /></td>
                  <td className="max-w-xs px-4 py-3 text-slate-600">
                    {request.adminRemark || '—'}
                    {request.resolvedByName ? (
                      <p className="mt-1 text-xs text-slate-400">— {request.resolvedByName}</p>
                    ) : null}
                  </td>
                  <td className="px-4 py-3">
                    {canReview && request.status === 'Pending' && String(request.employeeId?._id) !== selfId ? (
                      <div className="flex flex-wrap gap-1.5">
                        <button type="button" className={actionBtn} onClick={() => openDecision(request, 'mark')}>
                          <CheckCircle2 size={13} /> Mark
                        </button>
                        <button type="button" className={actionBtn} onClick={() => openDecision(request, 'grant')}>
                          <ShieldCheck size={13} /> Grant access
                        </button>
                        <button type="button" className={actionBtn} onClick={() => openDecision(request, 'reject')}>
                          <XCircle size={13} /> Reject
                        </button>
                      </div>
                    ) : request.status === 'Granted' && String(request.employeeId?._id) === selfId ? (
                      <button
                        type="button"
                        className={actionBtn}
                        disabled={busy === request._id}
                        onClick={() => selfMark(request)}
                      >
                        <CheckCircle2 size={13} /> {busy === request._id ? 'Marking…' : 'Mark attendance'}
                      </button>
                    ) : !canReview && request.status === 'Pending' ? (
                      <span className="text-xs font-medium text-amber-700">Awaiting admin review</span>
                    ) : request.status === 'Pending' && String(request.employeeId?._id) === selfId ? (
                      <span className="text-xs font-medium text-amber-700">Awaiting review</span>
                    ) : (
                      <span className="text-xs font-medium text-slate-400">Finalized</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {visible.length === 0 && (
          <p className="px-5 py-8 text-sm text-slate-400">
            {requests.length ? `No ${filter.toLowerCase()} regularization requests.` : 'No regularization requests yet.'}
          </p>
        )}
      </section>
      {!admin && (
        <p className="text-xs text-slate-400">
          Tip: once an admin grants access, the request shows a “Mark attendance” button so you can punch for that date.
        </p>
      )}
    </div>
  );
}
