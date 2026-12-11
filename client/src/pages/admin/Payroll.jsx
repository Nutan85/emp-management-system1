import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Upload } from 'lucide-react';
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
import { currentMonthInput, inr } from '../../lib/format';

const STATUSES = ['Pending', 'Processing', 'Paid'];

export default function PayrollPage() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const detailBase = pathname.startsWith('/manager') ? '/manager/team' : '/admin/employees';
  const [month, setMonth] = useState(currentMonthInput());
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [upload, setUpload] = useState(null);
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false);

  async function load(nextMonth = month) {
    try {
      setData(await api(`/payroll?month=${encodeURIComponent(nextMonth)}`));
    } catch (err) {
      setError(err.message);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function submitReceipt(event) {
    event.preventDefault();
    if (!file) return setError('Choose a receipt image or PDF');
    setBusy(true);
    setError('');
    try {
      const formData = new FormData();
      formData.append('receipt', file);
      formData.append('month', month);
      await api(`/payroll/${upload.employee._id}/receipt`, { method: 'POST', formData });
      setUpload(null);
      setFile(null);
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function setStatus(row, status) {
    setError('');
    try {
      await api(`/payroll/${row.payrollId}/status`, { method: 'PATCH', body: { status } });
      await load();
    } catch (err) {
      setError(err.message);
    }
  }

  const rows = data?.rows || [];
  const totals = rows.reduce(
    (sum, row) => {
      sum.gross += row.grossPay || 0;
      sum.deductions += row.totalDeductions || 0;
      sum.net += row.netPay || 0;
      return sum;
    },
    { gross: 0, deductions: 0, net: 0 }
  );

  return (
    <div>
      <PageHeader
        eyebrow="Payroll"
        title="Monthly Payroll"
        subtitle="Attendance-linked salary for the month, salary receipt uploads, and payment status."
        actions={
          <input
            type="month"
            className={`${inputClass} w-auto`}
            value={month}
            onChange={(event) => {
              setMonth(event.target.value);
              load(event.target.value);
            }}
          />
        }
      />
      <Alert>{error}</Alert>

      {!data ? (
        <Spinner />
      ) : (
        <>
          <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard label="Employees" value={rows.length} />
            <StatCard label="Gross pay" value={inr(totals.gross)} accent="text-sky-700 bg-sky-50" />
            <StatCard label="Deductions" value={inr(totals.deductions)} accent="text-rose-700 bg-rose-50" />
            <StatCard label="Net payable" value={inr(totals.net)} accent="text-emerald-700 bg-emerald-50" />
          </div>

          <div className="mt-4 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="overflow-x-auto">
              <table className="min-w-full text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                  <tr>
                    {['Employee', 'Late marks', 'Qualified overtime', 'Salary', 'Status', 'Actions'].map((heading) => (
                      <th key={heading} className="px-4 py-3 font-semibold">{heading}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <tr
                      key={row.employee._id}
                      onClick={() => navigate(`${detailBase}/${row.employee._id}`)}
                      className="cursor-pointer border-t border-slate-100 align-top transition hover:bg-slate-50"
                    >
                      <td className="px-4 py-3">
                        <span className="font-medium text-slate-900">{row.employee.name}</span>
                        <p className="text-xs text-slate-400">{row.employee.employeeId} · {row.employee.designation}</p>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <p className="font-semibold text-orange-700">{row.lateCount ?? 0}</p>
                        <p className="text-xs text-slate-400">{row.latePenaltyAbsentDays ?? 0} absent day penalty</p>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <p className="font-semibold text-indigo-700">{row.overtimeHours ?? 0} h</p>
                        <p className="text-xs text-slate-400">{inr(row.overtimePay)} qualified</p>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <p className="font-semibold">{inr(row.netPay)}</p>
                        <p className="text-xs text-slate-400">Monthly {inr(row.employee.salary)}</p>
                      </td>
                      <td className="px-4 py-3"><Badge value={row.paymentStatus} /></td>
                      <td className="px-4 py-3" onClick={(event) => event.stopPropagation()}>
                        <div className="flex flex-wrap gap-2">
                          <button type="button" className={btnGhost} onClick={() => { setUpload(row); setFile(null); setError(''); }}>
                            <Upload size={14} /> Receipt
                          </button>
                          <select
                            className={inputClass}
                            value={row.paymentStatus}
                            disabled={!row.payrollId}
                            onChange={(event) => setStatus(row, event.target.value)}
                          >
                            {STATUSES.map((status) => <option key={status}>{status}</option>)}
                          </select>
                        </div>
                        {!row.payrollId && (
                          <p className="mt-1 text-xs text-slate-400">Upload a receipt to set the payment status.</p>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {rows.length === 0 && <p className="px-5 py-8 text-sm text-slate-400">No employees in this scope.</p>}
          </div>
        </>
      )}

      {upload && (
        <Modal title={`Salary receipt · ${upload.employee.name}`} onClose={() => setUpload(null)}>
          <form onSubmit={submitReceipt} className="space-y-4">
            <Alert>{error}</Alert>
            <div className="rounded-xl bg-slate-50 px-4 py-3 text-sm text-slate-600">
              <p className="font-semibold text-slate-900">{upload.monthLabel}</p>
              <p className="mt-1">Net pay {inr(upload.netPay)} · {upload.presentDays} present of {upload.totalWorkingDays} working days</p>
            </div>
            <Field label="Receipt (image or PDF, up to 5MB)">
              <input
                type="file"
                accept="image/*,application/pdf"
                className={inputClass}
                onChange={(event) => setFile(event.target.files?.[0] || null)}
              />
            </Field>
            <div className="flex justify-end gap-2">
              <button type="button" className={btnGhost} onClick={() => setUpload(null)}>Cancel</button>
              <button className={btnPrimary} type="submit" disabled={busy}>{busy ? 'Uploading…' : 'Upload receipt'}</button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
