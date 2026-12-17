import { useEffect, useState } from 'react';
import { api } from '../../api';
import { Alert, Badge, Field, Modal, PageHeader, Spinner, btnGhost, btnPrimary, inputClass } from '../../components/ui';
import { inr, prettyDate } from '../../lib/format';

export default function AdminExpenses() {
  const [expenses, setExpenses] = useState(null);
  const [error, setError] = useState('');
  const [decision, setDecision] = useState(null);
  const [remark, setRemark] = useState('');
  const [busy, setBusy] = useState(false);
  const [statusFilter, setStatusFilter] = useState('All');

  async function load() {
    try {
      setExpenses((await api('/expenses')).expenses);
    } catch (err) {
      setError(err.message);
    }
  }

  useEffect(() => {
    load();
    const timer = setInterval(() => load().catch(() => {}), 5000);
    return () => clearInterval(timer);
  }, []);

  function open(expense, status) {
    setDecision({ expense, status });
    setRemark(status === 'Rejected' ? expense.remark || '' : '');
    setError('');
  }

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      await api(`/expenses/${decision.expense._id}/status`, {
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

  if (error && !expenses) return <p className="text-sm text-rose-600">{error}</p>;
  if (!expenses) return <Spinner />;

  const counts = {
    All: expenses.length,
    Pending: expenses.filter((expense) => expense.status === 'Pending').length,
    Approved: expenses.filter((expense) => expense.status === 'Approved').length,
    Rejected: expenses.filter((expense) => expense.status === 'Rejected').length,
  };
  const visibleExpenses = statusFilter === 'All' ? expenses : expenses.filter((expense) => expense.status === statusFilter);

  return (
    <div>
      <PageHeader eyebrow="Claims" title="Expense Claims" subtitle="Review travel, food, supplies, loan, and other bills. Claims older than 2 days need special approval code KP-ADMIN. Receipts can be images or PDFs up to 5MB." />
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
                {['Employee', 'Bill date', 'Project', 'Project details', 'Category', 'Amount', 'Description', 'Receipt', 'Status', 'Remark', 'Decision'].map((heading) => (
                  <th key={heading} className="px-4 py-3 font-semibold">{heading}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {visibleExpenses.map((expense) => (
                <tr key={expense._id} className="border-t border-slate-100 align-top">
                  <td className="px-4 py-3">
                    <p className="font-medium">{expense.employeeId?.name}</p>
                    <p className="text-xs text-slate-400">{prettyDate(expense.createdAt)}</p>
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    {prettyDate(expense.expenseDate || expense.createdAt)}
                    {expense.specialApproval ? <p className="text-xs text-amber-700">Special approval</p> : null}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    <p className="font-medium text-slate-800">{expense.projectName || '—'}</p>
                    {expense.projectCode ? <p className="text-xs text-slate-400">{expense.projectCode}</p> : null}
                  </td>
                  <td className="px-4 py-3 max-w-xs text-slate-600">{expense.projectDetails || '—'}</td>
                  <td className="px-4 py-3">{expense.category}</td>
                  <td className="px-4 py-3 font-semibold">{inr(expense.amount)}</td>
                  <td className="px-4 py-3 max-w-xs">{expense.description}</td>
                  <td className="px-4 py-3">
                    {expense.receiptFileUrl ? (
                      <a className="font-semibold text-teal-700" href={expense.receiptFileUrl} target="_blank" rel="noreferrer">Open</a>
                    ) : '—'}
                  </td>
                  <td className="px-4 py-3"><Badge value={expense.status} /></td>
                  <td className="px-4 py-3 max-w-xs text-slate-600">
                    {expense.remark || '—'}
                    {expense.remarkBy ? <p className="mt-1 text-xs text-slate-400">— {expense.remarkBy}</p> : null}
                  </td>
                  <td className="px-4 py-3">
                    {expense.status === 'Pending' ? (
                      <div className="flex gap-2">
                        <button type="button" className={btnGhost} onClick={() => open(expense, 'Approved')}>Approve</button>
                        <button type="button" className={btnGhost} onClick={() => open(expense, 'Rejected')}>Reject</button>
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
        {visibleExpenses.length === 0 && (
          <p className="px-5 py-8 text-sm text-slate-400">
            {expenses.length ? `No ${statusFilter.toLowerCase()} expense claims.` : 'No expense claims yet.'}
          </p>
        )}
      </div>

      {decision && (
        <Modal
          title={`${decision.status === 'Rejected' ? 'Reject' : 'Approve'} expense claim`}
          onClose={() => setDecision(null)}
        >
          <form onSubmit={submit} className="space-y-4">
            <Alert>{error}</Alert>
            <div className="rounded-xl bg-slate-50 px-4 py-3 text-sm text-slate-600">
              <p className="font-semibold text-slate-900">
                {decision.expense.employeeId?.name} · {decision.expense.category} · {inr(decision.expense.amount)}
              </p>
              <p className="mt-1">
                {decision.expense.projectName || 'Project not recorded'}
                {decision.expense.projectCode ? ` · ${decision.expense.projectCode}` : ''}
              </p>
              {decision.expense.projectDetails && <p className="mt-1 text-xs text-slate-500">{decision.expense.projectDetails}</p>}
              <p className="mt-1">{decision.expense.description}</p>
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
                    ? 'Tell the employee why this claim is rejected'
                    : 'Optional note shown to the employee'
                }
              />
            </Field>
            <div className="flex justify-end gap-2">
              <button type="button" className={btnGhost} onClick={() => setDecision(null)}>Cancel</button>
              <button className={btnPrimary} type="submit" disabled={busy}>
                {busy ? 'Saving…' : decision.status === 'Rejected' ? 'Reject claim' : 'Approve claim'}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
