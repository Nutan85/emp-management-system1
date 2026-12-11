import { useEffect, useState } from 'react';
import { Banknote, Clock, Plus, Wallet } from 'lucide-react';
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
import { inr, prettyDate, todayInput } from '../../lib/format';

const emptyForm = () => ({
  amount: '',
  reason: '',
  installments: '3',
  requiredDate: todayInput(),
});

function dateInput(value) {
  if (!value) return todayInput();
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return todayInput();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

export default function EmployeeAdvancePayment() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [busy, setBusy] = useState(false);
  const [statusFilter, setStatusFilter] = useState('All');

  async function load() {
    setData(await api('/advances'));
  }

  useEffect(() => {
    load().catch((err) => setError(err.message));
  }, []);

  function openCreate() {
    setEditing(null);
    setForm(emptyForm());
    setOpen(true);
    setError('');
    setMessage('');
  }

  function openEdit(advance) {
    setEditing(advance);
    setForm({
      amount: String(advance.amount),
      reason: advance.reason || '',
      installments: String(advance.installments || 1),
      requiredDate: dateInput(advance.requiredDate),
    });
    setOpen(true);
    setError('');
    setMessage('');
  }

  async function submit(event) {
    event.preventDefault();
    setError('');
    setMessage('');
    setBusy(true);
    try {
      if (editing) {
        await api(`/advances/${editing._id}`, { method: 'PATCH', body: form });
        setMessage('Pending advance request updated.');
      } else {
        await api('/advances', { method: 'POST', body: form });
        setMessage('Advance request submitted for admin approval.');
      }
      setOpen(false);
      setEditing(null);
      setForm(emptyForm());
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function cancelRequest(advance) {
    if (!window.confirm('Cancel this pending advance request?')) return;
    setError('');
    setMessage('');
    try {
      await api(`/advances/${advance._id}`, { method: 'DELETE' });
      setMessage('Pending advance request cancelled.');
      await load();
    } catch (err) {
      setError(err.message);
    }
  }

  if (!data && !error) return <Spinner />;

  const summary = data?.summary || {};
  const advances = data?.advances || [];
  const statusCounts = {
    All: advances.length,
    Pending: advances.filter((advance) => advance.status === 'Pending').length,
    Approved: advances.filter((advance) => advance.status === 'Approved').length,
    Rejected: advances.filter((advance) => advance.status === 'Rejected').length,
  };
  const visibleAdvances = statusFilter === 'All' ? advances : advances.filter((advance) => advance.status === statusFilter);
  const requested = Number(form.amount) || 0;
  const installments = Number(form.installments) || 1;
  const monthly = requested > 0 ? Math.ceil(requested / installments) : 0;

  return (
    <div>
      <PageHeader
        eyebrow="Finance"
        title="Advance Payment"
        subtitle="Apply for a salary advance or loan, track approvals, and see the deductions linked to your pay."
        actions={
          <button
            type="button"
            className={btnPrimary}
            onClick={openCreate}
          >
            <Plus size={16} /> Apply for advance
          </button>
        }
      />
      <div className="space-y-3">
        <Alert>{!open ? error : ''}</Alert>
        <Alert tone="ok">{message}</Alert>
      </div>

      {data && (
        <>
          <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard label="Outstanding advance" value={inr(summary.outstanding)} hint="Approved amount pending recovery" icon={Wallet} />
            <StatCard label="Approved total" value={inr(summary.approvedTotal)} hint={`${summary.approvedCount || 0} approved request(s)`} icon={Banknote} accent="text-indigo-700 bg-indigo-50" />
            <StatCard label="Pending requests" value={inr(summary.pendingTotal)} hint={`${summary.pendingCount || 0} awaiting review`} icon={Clock} accent="text-amber-700 bg-amber-50" />
            <StatCard label="Monthly installment" value={inr(summary.monthlyInstallment)} hint="Deducted from monthly salary" icon={Banknote} accent="text-rose-700 bg-rose-50" />
          </div>

          <div className="mt-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-400">Current salary deductions</h2>
            <div className="mt-3 grid gap-4 sm:grid-cols-3">
              <div>
                <p className="text-xs text-slate-500">Existing salary loan</p>
                <p className="mt-1 text-lg font-semibold">{inr(data.profile?.loan)}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Other deductions</p>
                <p className="mt-1 text-lg font-semibold">{inr(data.profile?.deduction)}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Monthly salary</p>
                <p className="mt-1 text-lg font-semibold">{inr(data.profile?.salary)}</p>
              </div>
            </div>
          </div>

          <section className="mt-4 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="flex flex-col gap-3 border-b border-slate-100 px-5 py-4 lg:flex-row lg:items-end lg:justify-between">
              <div>
                <h2 className="font-semibold">Advance history</h2>
                <p className="mt-1 text-sm text-slate-500">Every advance or extra payment request with its approval status.</p>
              </div>
              <div className="flex flex-wrap gap-2">
                {['All', 'Pending', 'Approved', 'Rejected'].map((value) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => setStatusFilter(value)}
                    className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
                      statusFilter === value
                        ? 'border-teal-700 bg-teal-700 text-white shadow-sm'
                        : 'border-slate-200 bg-white text-slate-600 hover:border-teal-300 hover:text-teal-700'
                    }`}
                  >
                    {value}
                    <span className={`rounded-full px-1.5 py-0.5 text-[10px] ${statusFilter === value ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-500'}`}>
                      {statusCounts[value]}
                    </span>
                  </button>
                ))}
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="min-w-full text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                  <tr>
                    {['Requested', 'Amount', 'Installments', 'Required date', 'Reason', 'Status', 'Approved / Reviewed by', 'Remark', 'Actions'].map((heading) => (
                      <th key={heading} className="px-4 py-3 font-semibold">{heading}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {visibleAdvances.map((advance) => (
                    <tr key={advance._id} className="border-t border-slate-100 align-top">
                      <td className="px-4 py-3 whitespace-nowrap text-slate-500">{prettyDate(advance.createdAt)}</td>
                      <td className="px-4 py-3 font-semibold">{inr(advance.amount)}</td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        {advance.installments} × {inr(advance.installmentAmount)}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">{prettyDate(advance.requiredDate)}</td>
                      <td className="px-4 py-3 max-w-xs text-slate-600">{advance.reason}</td>
                      <td className="px-4 py-3"><Badge value={advance.status} /></td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        {advance.status === 'Pending' ? (
                          <span className="text-xs text-slate-400">Awaiting review</span>
                        ) : (
                          <span className="text-sm text-slate-700">
                            {advance.reviewedByName || advance.remarkBy || 'Administration'}
                            <span className="ml-1 text-xs text-slate-400">({advance.reviewedByRole || 'Admin'})</span>
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 max-w-xs text-slate-600">
                        {advance.remark || '—'}
                        {advance.remarkBy ? <p className="mt-1 text-xs text-slate-400">— {advance.remarkBy}</p> : null}
                      </td>
                      <td className="px-4 py-3">
                        {advance.status === 'Pending' ? (
                          <div className="flex flex-wrap gap-2 whitespace-nowrap">
                            <button type="button" className="text-xs font-semibold text-teal-700" onClick={() => openEdit(advance)}>
                              Edit
                            </button>
                            <button type="button" className="text-xs font-semibold text-rose-600" onClick={() => cancelRequest(advance)}>
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400">Locked</span>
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
          </section>
        </>
      )}

      {open && (
        <Modal title={editing ? 'Edit pending advance request' : 'Apply for advance payment'} onClose={() => setOpen(false)}>
          <form onSubmit={submit} className="space-y-4">
            <Alert>{error}</Alert>
            <p className="rounded-xl bg-slate-50 px-4 py-3 text-sm text-slate-600">
              {editing
                ? 'This request is still pending. You can change the amount, installments, required date and reason until it is approved or rejected.'
                : 'Your request goes to your reporting manager and admin for approval.'}
            </p>
            <Field label="Advance amount (INR)">
              <input
                className={inputClass}
                type="number"
                min="1"
                step="1"
                required
                value={form.amount}
                onChange={(event) => setForm({ ...form, amount: event.target.value })}
              />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Repayment installments">
                <select
                  className={inputClass}
                  value={form.installments}
                  onChange={(event) => setForm({ ...form, installments: event.target.value })}
                >
                  {[1, 2, 3, 4, 5, 6, 9, 12, 18, 24, 36].map((count) => (
                    <option key={count} value={count}>{count} month{count === 1 ? '' : 's'}</option>
                  ))}
                </select>
              </Field>
              <Field label="Required date">
                <input
                  className={inputClass}
                  type="date"
                  required
                  min={editing ? undefined : todayInput()}
                  value={form.requiredDate}
                  onChange={(event) => setForm({ ...form, requiredDate: event.target.value })}
                />
              </Field>
            </div>
            <p className="rounded-xl bg-slate-50 px-4 py-3 text-sm text-slate-600">
              Estimated deduction: <span className="font-semibold text-slate-900">{inr(monthly)}</span> per month for {installments} month{installments === 1 ? '' : 's'}.
            </p>
            <Field label="Reason">
              <textarea
                className={inputClass}
                rows={4}
                required
                value={form.reason}
                onChange={(event) => setForm({ ...form, reason: event.target.value })}
              />
            </Field>
            <div className="flex justify-end gap-2">
              <button type="button" className={btnGhost} onClick={() => setOpen(false)}>Cancel</button>
              <button className={btnPrimary} type="submit" disabled={busy}>
                {busy ? 'Saving…' : editing ? 'Save changes' : 'Submit request'}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
