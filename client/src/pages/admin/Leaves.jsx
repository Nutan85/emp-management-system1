import { useEffect, useState } from 'react';
import { api } from '../../api';
import { Alert, Badge, Field, Modal, PageHeader, Spinner, btnGhost, btnPrimary, inputClass } from '../../components/ui';
import { prettyDate } from '../../lib/format';

export default function AdminLeaves() {
  const [leaves, setLeaves] = useState(null);
  const [error, setError] = useState('');
  const [decision, setDecision] = useState(null);
  const [remark, setRemark] = useState('');
  const [busy, setBusy] = useState(false);
  const [statusFilter, setStatusFilter] = useState('All');

  async function load() {
    try {
      const data = await api('/leaves');
      setLeaves(data.leaves);
    } catch (err) {
      setError(err.message);
    }
  }

  useEffect(() => {
    load();
    const timer = setInterval(() => load().catch(() => {}), 5000);
    return () => clearInterval(timer);
  }, []);

  function open(leave, status) {
    setDecision({ leave, status });
    setRemark(status === 'Rejected' ? leave.remark || '' : '');
    setError('');
  }

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      await api(`/leaves/${decision.leave._id}/status`, {
        method: 'PATCH',
        body: { status: decision.status, remark },
      });
      setDecision(null);
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  if (error && !leaves) return <p className="text-sm text-rose-600">{error}</p>;
  if (!leaves) return <Spinner />;

  const counts = {
    All: leaves.length,
    Pending: leaves.filter((leave) => leave.status === 'Pending').length,
    Approved: leaves.filter((leave) => leave.status === 'Approved').length,
    Rejected: leaves.filter((leave) => leave.status === 'Rejected').length,
  };
  const visibleLeaves = statusFilter === 'All' ? leaves : leaves.filter((leave) => leave.status === statusFilter);

  return (
    <div>
      <PageHeader eyebrow="Approvals" title="Leave Requests" subtitle="Approve or reject casual, sick, comp off, and earned leave. Approved days are marked On Leave." />
      <Alert>{error}</Alert>

      <div className="mt-4 flex flex-wrap gap-2">
        {['All', 'Pending', 'Approved', 'Rejected'].map((value) => (
          <button
            key={value}
            type="button"
            onClick={() => setStatusFilter(value)}
            className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${
              statusFilter === value
                ? 'border-teal-700 bg-teal-700 text-white shadow-sm'
                : 'border-slate-200 bg-white text-slate-600 hover:border-teal-300 hover:text-teal-700'
            }`}
          >
            {value}
            <span className={`rounded-full px-1.5 py-0.5 text-[10px] ${statusFilter === value ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-500'}`}>
              {counts[value]}
            </span>
          </button>
        ))}
      </div>

      <div className="mt-4 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="min-w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
              <tr>
                {['Employee', 'Type', 'Dates', 'Reason', 'Status', 'Remark', 'Decision'].map((heading) => (
                  <th key={heading} className="px-4 py-3 font-semibold">{heading}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {visibleLeaves.map((leave) => (
                <tr key={leave._id} className="border-t border-slate-100 align-top">
                  <td className="px-4 py-3">
                    <p className="font-medium">{leave.employeeId?.name}</p>
                    <p className="text-xs text-slate-400">{leave.employeeId?.employeeId}</p>
                  </td>
                  <td className="px-4 py-3">{leave.leaveType}</td>
                  <td className="px-4 py-3 whitespace-nowrap">{prettyDate(leave.startDate)} – {prettyDate(leave.endDate)}</td>
                  <td className="px-4 py-3 max-w-xs">{leave.reason}</td>
                  <td className="px-4 py-3"><Badge value={leave.status} /></td>
                  <td className="px-4 py-3 max-w-xs text-slate-600">
                    {leave.remark || '—'}
                    {leave.remarkBy ? <p className="mt-1 text-xs text-slate-400">— {leave.remarkBy}</p> : null}
                  </td>
                  <td className="px-4 py-3">
                    {leave.status === 'Pending' ? (
                      <div className="flex gap-2">
                        <button type="button" className={btnGhost} onClick={() => open(leave, 'Approved')}>Approve</button>
                        <button type="button" className={btnGhost} onClick={() => open(leave, 'Rejected')}>Reject</button>
                      </div>
                    ) : (
                      <span className="text-xs font-medium text-slate-400">Finalized</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {visibleLeaves.length === 0 && (
          <p className="px-5 py-8 text-sm text-slate-400">
            {leaves.length ? `No ${statusFilter.toLowerCase()} leave requests.` : 'No leave requests yet.'}
          </p>
        )}
      </div>

      {decision && (
        <Modal
          title={`${decision.status === 'Rejected' ? 'Reject' : 'Approve'} leave request`}
          onClose={() => setDecision(null)}
        >
          <form onSubmit={submit} className="space-y-4">
            <Alert>{error}</Alert>
            <div className="rounded-xl bg-slate-50 px-4 py-3 text-sm text-slate-600">
              <p className="font-semibold text-slate-900">{decision.leave.employeeId?.name}</p>
              <p className="mt-1">
                {decision.leave.leaveType} · {prettyDate(decision.leave.startDate)} – {prettyDate(decision.leave.endDate)}
              </p>
              <p className="mt-1 text-slate-500">{decision.leave.reason}</p>
            </div>
            <Field label={decision.status === 'Rejected' ? 'Rejection reason / remark' : 'Remark (optional)'}>
              <textarea
                className={inputClass}
                rows={4}
                value={remark}
                onChange={(event) => setRemark(event.target.value)}
                required={decision.status === 'Rejected'}
                placeholder={
                  decision.status === 'Rejected'
                    ? 'Tell the employee why this leave is rejected'
                    : 'Optional note shown to the employee'
                }
              />
            </Field>
            <div className="flex justify-end gap-2">
              <button type="button" className={btnGhost} onClick={() => setDecision(null)}>Cancel</button>
              <button className={btnPrimary} type="submit" disabled={busy}>
                {busy ? 'Saving…' : decision.status === 'Rejected' ? 'Reject request' : 'Approve request'}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
