import { useEffect, useState } from 'react';
import { Download, ExternalLink, RotateCw, ZoomIn, ZoomOut } from 'lucide-react';
import { api } from '../../api';
import { Alert, Badge, Field, Modal, PageHeader, Spinner, btnDanger, btnGhost, btnPrimary, inputClass } from '../../components/ui';
import { inr, prettyDate } from '../../lib/format';

function ReceiptViewer({ url }) {
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0);
  const [asDocument, setAsDocument] = useState(false);

  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-white px-3 py-2">
        <p className="text-xs font-semibold text-slate-500">Receipt preview</p>
        <div className="flex items-center gap-1.5">
          <button type="button" className={btnGhost} onClick={() => setZoom((z) => Math.max(0.5, z - 0.25))} title="Zoom out"><ZoomOut size={14} /></button>
          <span className="w-12 text-center text-xs font-semibold text-slate-500">{Math.round(zoom * 100)}%</span>
          <button type="button" className={btnGhost} onClick={() => setZoom((z) => Math.min(3, z + 0.25))} title="Zoom in"><ZoomIn size={14} /></button>
          <button type="button" className={btnGhost} onClick={() => setRotation((r) => (r + 90) % 360)} title="Rotate"><RotateCw size={14} /></button>
          <a href={url} target="_blank" rel="noreferrer" className={`${btnGhost} inline-flex items-center gap-1`}>
            <ExternalLink size={13} /> Open
          </a>
        </div>
      </div>
      <div className="max-h-[55vh] overflow-auto p-3">
        {asDocument ? (
          <iframe src={url} title="Receipt document" className="h-[50vh] w-full rounded-lg bg-white" />
        ) : (
          <div className="grid place-items-center">
            <img
              src={url}
              alt="Expense receipt"
              onError={() => setAsDocument(true)}
              style={{ transform: `scale(${zoom}) rotate(${rotation}deg)`, transformOrigin: 'center' }}
              className="max-w-full rounded-lg bg-white shadow-sm transition-transform"
            />
          </div>
        )}
      </div>
      <div className="border-t border-slate-200 bg-white px-3 py-2 text-right">
        <a href={url} download className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700 hover:underline">
          <Download size={12} /> Download receipt
        </a>
      </div>
    </div>
  );
}

export default function AdminExpenses() {
  const [expenses, setExpenses] = useState(null);
  const [error, setError] = useState('');
  const [decision, setDecision] = useState(null);
  const [receipt, setReceipt] = useState(null);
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
                      <button type="button" className="font-semibold text-teal-700 hover:underline" onClick={() => setReceipt(expense)}>
                        Open
                      </button>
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

      {receipt && (
        <Modal title="Receipt review" onClose={() => setReceipt(null)} wide>
          <div className="space-y-4">
            <div className="rounded-xl bg-slate-50 px-4 py-3 text-sm text-slate-600">
              <p className="font-semibold text-slate-900">
                {receipt.employeeId?.name} · {receipt.category} · {inr(receipt.amount)}
              </p>
              <p className="mt-1">
                Bill date: {prettyDate(receipt.expenseDate || receipt.createdAt)}
                {receipt.projectName ? ` · ${receipt.projectName}` : ''}
                {receipt.projectCode ? ` (${receipt.projectCode})` : ''}
              </p>
              {receipt.projectDetails && <p className="mt-1 text-xs text-slate-500">{receipt.projectDetails}</p>}
              <p className="mt-1">{receipt.description}</p>
              <div className="mt-2"><Badge value={receipt.status} /></div>
            </div>
            <ReceiptViewer url={receipt.receiptFileUrl} />
            {receipt.status === 'Pending' && (
              <div className="flex justify-end gap-2">
                <button type="button" className={btnDanger} onClick={() => { setReceipt(null); open(receipt, 'Rejected'); }}>
                  Reject
                </button>
                <button type="button" className={btnPrimary} onClick={() => { setReceipt(null); open(receipt, 'Approved'); }}>
                  Approve
                </button>
              </div>
            )}
          </div>
        </Modal>
      )}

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
