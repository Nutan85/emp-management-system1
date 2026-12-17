import { useEffect, useState } from 'react';
import { Banknote, Clock, Wallet } from 'lucide-react';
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
} from '../../components/ui';
import { inr, prettyDate } from '../../lib/format';

export default function AdminAdvances() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [decision, setDecision] = useState(null);
  const [remark, setRemark] = useState('');
  const [busy, setBusy] = useState(false);
  const [statusFilter, setStatusFilter] = useState('All');

  async function load() {
    setData(await api('/advances'));
  }

  useEffect(() => {
    load().catch((err) => setError(err.message));
    const timer = setInterval(() => load().catch(() => {}), 5000);
    return () => clearInterval(timer);
  }, []);

  function open(advance, status) {
    setDecision({ advance, status });
    setRemark(status === 'Rejected' ? advance.remark || '' : '');
    setError('');
  }

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      await api(`/advances/${decision.advance._id}/status`, {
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

  if (error && !data) return <p className="text-sm text-rose-600">{error}</p>;
  if (!data) return <Spinner />;

  const summary = data.summary || {};
  const advances = data.advances || [];
  const counts = {
    All: advances.length,
    Pending: advances.filter((advance) => advance.status === 'Pending').length,
    Approved: advances.filter((advance) => advance.status === 'Approved').length,
    Rejected: advances.filter((advance) => advance.status === 'Rejected').length,
  };
  const visibleAdvances = statusFilter === 'All' ? advances : advances.filter((advance) => advance.status === statusFilter);

  return (
    <div>
      <PageHeader
        eyebrow="Approvals"
        title="Advance Requests"
        subtitle="Review salary advance and loan applications. Approved installments are deducted from monthly pay."
      />
      <Alert>{error}</Alert>

      <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Approved total" value={inr(summary.approvedTotal)} hint={`${summary.approvedCount || 0} approved request(s)`} icon={Banknote} />
        <StatCard label="Outstanding" value={inr(summary.outstanding)} hint="Pending recovery from salaries" icon={Wallet} accent="text-indigo-700 bg-indigo-50" />
        <StatCard label="Pending requests" value={inr(summary.pendingTotal)} hint={`${summary.pendingCount || 0} awaiting review`} icon={Clock} accent="text-amber-700 bg-amber-50" />
        <StatCard label="Monthly deduction" value={inr(summary.monthlyInstallment)} hint="Across approved advances" icon={Banknote} accent="text-rose-700 bg-rose-50" />
      </div>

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
                {['Employee', 'Requested', 'Amount', 'Installments', 'Required date', 'Reason', 'Status', 'Approved / Reviewed by', 'Remark', 'Decision'].map((heading) => (
                  <th key={heading} className="px-4 py-3 font-semibold">{heading}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {visibleAdvances.map((advance) => (
                <tr key={advance._id} className="border-t border-slate-100 align-top">
                  <td className="px-4 py-3">
                    <p className="font-medium">{advance.employeeId?.name}</p>
                    <p className="text-xs text-slate-400">{advance.employeeId?.employeeId}</p>
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap text-slate-500">{prettyDate(advance.createdAt)}</td>
                  <td className="px-4 py-3 font-semibold">{inr(advance.amount)}</td>
                  <td className="px-4 py-3 whitespace-nowrap">{advance.installments} × {inr(advance.installmentAmount)}</td>
                  <td className="px-4 py-3 whitespace-nowrap">{prettyDate(advance.requiredDate)}</td>
                  <td className="px-4 py-3 max-w-xs text-slate-600">{advance.reason}</td>
                  <td className="px-4 py-3"><Badge value={advance.status} /></td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    {advance.status === 'Pending' ? (
                      <span className="text-xs text-slate-400">Awaiting review</span>
                    ) : (
                      <>
                        <span className="text-sm text-slate-700">{advance.reviewedByName || advance.remarkBy || 'Administration'}</span>
                        <p className="text-xs text-slate-400">{advance.reviewedByRole || 'Admin'}</p>
                      </>
                    )}
                  </td>
                  <td className="px-4 py-3 max-w-xs text-slate-600">
                    {advance.remark || '—'}
                    {advance.remarkBy ? <p className="mt-1 text-xs text-slate-400">— {advance.remarkBy}</p> : null}
                  </td>
                  <td className="px-4 py-3">
                    {advance.status === 'Pending' ? (
                      <div className="flex gap-2">
                        <button type="button" className={btnGhost} onClick={() => open(advance, 'Approved')}>Approve</button>
                        <button type="button" className={btnGhost} onClick={() => open(advance, 'Rejected')}>Reject</button>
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
        {visibleAdvances.length === 0 && (
          <p className="px-5 py-8 text-sm text-slate-400">
            {advances.length ? `No ${statusFilter.toLowerCase()} advance requests.` : 'No advance requests yet.'}
          </p>
        )}
      </div>

      {decision && (
        <Modal
          title={`${decision.status === 'Rejected' ? 'Reject' : 'Approve'} advance request`}
          onClose={() => setDecision(null)}
        >
          <form onSubmit={submit} className="space-y-4">
            <Alert>{error}</Alert>
            <div className="rounded-xl bg-slate-50 px-4 py-3 text-sm text-slate-600">
              <p className="font-semibold text-slate-900">
                {decision.advance.employeeId?.name} · {inr(decision.advance.amount)}
              </p>
              <p className="mt-1">
                {decision.advance.installments} month repayment · {inr(decision.advance.installmentAmount)} per month
              </p>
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
                    ? 'Explain why this advance is rejected'
                    : 'Approve recovery schedule or any note for the employee'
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
