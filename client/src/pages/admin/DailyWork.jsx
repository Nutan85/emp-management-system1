import { useEffect, useState } from 'react';
import { api } from '../../api';
import {
  Alert,
  Badge,
  Field,
  Modal,
  PageHeader,
  Spinner,
  StatCard,
  btnGhost,
  btnPrimary,
  inputClass,
  labelClass,
} from '../../components/ui';
import { useAuth } from '../../context/AuthContext';
import { prettyDate } from '../../lib/format';

export default function DailyWorkReview() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';
  const [data, setData] = useState(null);
  const [employees, setEmployees] = useState([]);
  const [managers, setManagers] = useState([]);
  const [filters, setFilters] = useState({ employeeId: '', managerId: '', date: '', status: '' });
  const [review, setReview] = useState(null);
  const [remark, setRemark] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function load(next = filters) {
    const params = new URLSearchParams();
    Object.entries(next).forEach(([key, value]) => {
      if (value) params.set(key, value);
    });
    try {
      setData(await api(`/daily-work?${params.toString()}`));
    } catch (err) {
      setError(err.message);
    }
  }

  useEffect(() => {
    load();
    api('/employees?role=employee').then((result) => setEmployees(result.employees)).catch(() => {});
    if (isAdmin) {
      api('/employees?role=manager').then((result) => setManagers(result.employees)).catch(() => {});
    }
  }, [isAdmin]);

  function apply(next) {
    setFilters(next);
    load(next);
  }

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      await api(`/daily-work/${review._id}/review`, { method: 'PATCH', body: { remark } });
      setReview(null);
      setRemark('');
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  const entries = data?.dailyWorks || [];

  return (
    <div>
      <PageHeader
        eyebrow="Daily reports"
        title="Daily Work"
        subtitle={
          isAdmin
            ? 'Every daily work submission across teams. Filter by employee, manager, date, or status.'
            : 'Daily work submitted by the employees who report to you.'
        }
      />
      <Alert>{error}</Alert>

      <div className="mt-4 grid gap-4 sm:grid-cols-3">
        <StatCard
          label="Submissions"
          value={data?.summary.total ?? 0}
          hint="All submissions"
          active={!filters.status}
          onClick={() => apply({ ...filters, status: '' })}
        />
        <StatCard
          label="Awaiting review"
          value={data?.summary.submitted ?? 0}
          accent="text-amber-700 bg-amber-50"
          hint="Click to filter"
          active={filters.status === 'submitted'}
          onClick={() => apply({ ...filters, status: 'submitted' })}
        />
        <StatCard
          label="Reviewed"
          value={data?.summary.reviewed ?? 0}
          accent="text-emerald-700 bg-emerald-50"
          hint="Click to filter"
          active={filters.status === 'reviewed'}
          onClick={() => apply({ ...filters, status: 'reviewed' })}
        />
      </div>

      <div className="mt-4 grid gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm md:grid-cols-4">
        <label>
          <span className={labelClass}>Employee</span>
          <select className={inputClass} value={filters.employeeId} onChange={(event) => apply({ ...filters, employeeId: event.target.value })}>
            <option value="">All employees</option>
            {employees.map((employee) => (
              <option key={employee._id} value={employee._id}>{employee.name} ({employee.employeeId})</option>
            ))}
          </select>
        </label>
        {isAdmin && (
          <label>
            <span className={labelClass}>Reporting manager</span>
            <select className={inputClass} value={filters.managerId} onChange={(event) => apply({ ...filters, managerId: event.target.value })}>
              <option value="">All managers</option>
              {managers.map((manager) => (
                <option key={manager._id} value={manager._id}>{manager.name}</option>
              ))}
            </select>
          </label>
        )}
        <label>
          <span className={labelClass}>Date</span>
          <input type="date" className={inputClass} value={filters.date} onChange={(event) => apply({ ...filters, date: event.target.value })} />
        </label>
        <label>
          <span className={labelClass}>Status</span>
          <select className={inputClass} value={filters.status} onChange={(event) => apply({ ...filters, status: event.target.value })}>
            <option value="">All statuses</option>
            <option value="submitted">Submitted</option>
            <option value="reviewed">Reviewed</option>
          </select>
        </label>
      </div>

      {!data ? (
        <Spinner />
      ) : (
        <div className="mt-4 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="min-w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  {['Employee', 'Date', 'Work done', 'Tasks / hours', 'Blockers / next plan', 'Status', 'Remarks', 'Review'].map((heading) => (
                    <th key={heading} className="px-4 py-3 font-semibold">{heading}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {entries.map((entry) => (
                  <tr key={entry._id} className="border-t border-slate-100 align-top">
                    <td className="px-4 py-3">
                      <p className="font-medium">{entry.employeeId?.name}</p>
                      <p className="text-xs text-slate-400">
                        {entry.employeeId?.employeeId}
                        {entry.managerId?.name ? ` · reports to ${entry.managerId.name}` : ''}
                      </p>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">{prettyDate(entry.date)}</td>
                    <td className="max-w-sm px-4 py-3 whitespace-pre-line text-slate-700">{entry.summary}</td>
                    <td className="max-w-xs px-4 py-3 whitespace-pre-line text-slate-600">
                      {entry.tasksWorkedOn || '—'}
                      {entry.hoursSpent ? <p className="mt-1 text-xs text-slate-400">{entry.hoursSpent}h logged</p> : null}
                    </td>
                    <td className="max-w-xs px-4 py-3 text-slate-600">
                      {entry.blockers ? <p><span className="font-semibold">Blockers: </span>{entry.blockers}</p> : null}
                      {entry.nextPlan ? <p className="mt-1"><span className="font-semibold">Next: </span>{entry.nextPlan}</p> : null}
                      {!entry.blockers && !entry.nextPlan && '—'}
                    </td>
                    <td className="px-4 py-3"><Badge value={entry.status === 'reviewed' ? 'Reviewed' : 'Submitted'} /></td>
                    <td className="max-w-xs px-4 py-3 text-slate-600">
                      {entry.managerRemark ? <p><span className="font-semibold">Manager: </span>{entry.managerRemark}</p> : null}
                      {entry.adminRemark ? <p className="mt-1"><span className="font-semibold">Admin: </span>{entry.adminRemark}</p> : null}
                      {!entry.managerRemark && !entry.adminRemark && '—'}
                    </td>
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        className={btnGhost}
                        onClick={() => {
                          setReview(entry);
                          setRemark(isAdmin ? entry.adminRemark || '' : entry.managerRemark || '');
                          setError('');
                        }}
                      >
                        {entry.status === 'reviewed' ? 'Update remark' : 'Review'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {entries.length === 0 && <p className="px-5 py-8 text-sm text-slate-400">No daily work submissions for these filters.</p>}
        </div>
      )}

      {review && (
        <Modal title={`Review · ${review.employeeId?.name} · ${prettyDate(review.date)}`} onClose={() => setReview(null)}>
          <form onSubmit={submit} className="space-y-4">
            <Alert>{error}</Alert>
            <div className="rounded-xl bg-slate-50 px-4 py-3 text-sm text-slate-600">
              <p className="whitespace-pre-line text-slate-800">{review.summary}</p>
              {review.blockers ? <p className="mt-2"><span className="font-semibold">Blockers: </span>{review.blockers}</p> : null}
            </div>
            <Field label={isAdmin ? 'Admin remark' : 'Manager remark'}>
              <textarea
                className={inputClass}
                rows={4}
                value={remark}
                onChange={(event) => setRemark(event.target.value)}
                placeholder="Feedback for the employee"
              />
            </Field>
            <div className="flex justify-end gap-2">
              <button type="button" className={btnGhost} onClick={() => setReview(null)}>Cancel</button>
              <button className={btnPrimary} type="submit" disabled={busy}>{busy ? 'Saving…' : 'Mark reviewed'}</button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
