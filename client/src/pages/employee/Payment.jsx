import { useEffect, useState } from 'react';
import { Banknote, CalendarCheck, Clock, Download, FileText, Wallet } from 'lucide-react';
import { api } from '../../api';
import SalarySlipModal from '../../components/SalarySlipModal';
import { Alert, Badge, PageHeader, Spinner, StatCard, btnPrimary } from '../../components/ui';
import { currentMonthInput, inr, prettyMonth } from '../../lib/format';

export default function EmployeePayment() {
  const [month, setMonth] = useState(currentMonthInput());
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [slipBusy, setSlipBusy] = useState('');
  const [preview, setPreview] = useState(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    api(`/payroll/me?month=${month}`)
      .then((payload) => {
        if (active) {
          setData(payload);
          setError('');
        }
      })
      .catch((err) => {
        if (active) setError(err.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [month]);

  async function generateSlip(targetMonth) {
    setSlipBusy(targetMonth);
    setError('');
    try {
      const payload =
        targetMonth === month && data?.slip
          ? data
          : await api(`/payroll/me?month=${targetMonth}`);
      if (!payload?.slip) throw new Error('Salary slip data is not available for this month');
      setPreview({ slip: payload.slip, employee: payload.employee });
    } catch (err) {
      setError(err.message);
    } finally {
      setSlipBusy('');
    }
  }

  const snapshot = data?.snapshot;
  const payslips = data?.payslips || [];

  return (
    <div>
      <PageHeader
        eyebrow="Payroll"
        title="Payment"
        subtitle="Attendance-linked salary breakdown, monthly payslips, and receipts uploaded by the admin."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm shadow-sm">
              <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">Month</span>
              <input
                className="bg-transparent text-sm font-medium text-slate-800 outline-none"
                type="month"
                value={month}
                max={currentMonthInput()}
                onChange={(event) => setMonth(event.target.value)}
              />
            </label>
            <button
              type="button"
              className={btnPrimary}
              onClick={() => generateSlip(month)}
              disabled={slipBusy === month || loading}
            >
              <Download size={16} /> {slipBusy === month ? 'Preparing…' : 'Generate Salary Slip (PDF)'}
            </button>
          </div>
        }
      />
      <Alert>{error}</Alert>

      {loading || !snapshot ? (
        <Spinner />
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard label="Working days" value={snapshot.totalWorkingDays} hint="Mon–Fri in the month" icon={CalendarCheck} />
            <StatCard label="Present days" value={snapshot.presentDays} hint="Includes late punch-ins" icon={CalendarCheck} accent="text-emerald-700 bg-emerald-50" />
            <StatCard label="Absent days" value={snapshot.absentDays} hint="Unpaid absence" icon={Clock} accent="text-rose-700 bg-rose-50" />
            <StatCard label="Half days" value={snapshot.halfDays} hint="Half-day attendance" icon={Clock} accent="text-amber-700 bg-amber-50" />
            <StatCard label="Paid leaves" value={snapshot.paidLeaves} hint="Approved leave days" icon={CalendarCheck} accent="text-sky-700 bg-sky-50" />
            <StatCard label="Late marks" value={snapshot.lateCount ?? 0} hint={`${snapshot.latePenaltyAbsentDays ?? 0} absent day penalty`} icon={Clock} accent="text-orange-700 bg-orange-50" />
            <StatCard label="Late penalty" value={`${snapshot.latePenaltyAbsentDays ?? 0} d`} hint="Every 2 late marks = 0.5 day" icon={Clock} accent="text-rose-700 bg-rose-50" />
            <StatCard label="Qualified overtime" value={`${snapshot.overtimeHours} h`} hint={inr(snapshot.overtimePay)} icon={Clock} accent="text-indigo-700 bg-indigo-50" />
          </div>

          <div className="mt-4 grid gap-4 lg:grid-cols-3">
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <h2 className="font-semibold">Earnings</h2>
              <p className="mt-1 text-xs text-slate-400">{snapshot.monthLabel} · attendance-linked</p>
              <dl className="mt-4 space-y-2.5 text-sm">
                <Row label="Basic pay" value={inr(snapshot.basicPay)} />
                <Row label="HRA" value={inr(snapshot.hra)} />
                <Row label="Other allowances" value={inr(snapshot.allowances)} />
                <Row label="Overtime pay" value={inr(snapshot.overtimePay)} />
                <div className="border-t border-slate-100 pt-2.5">
                  <Row label="Gross earnings" value={inr(snapshot.grossPay)} strong />
                </div>
              </dl>
            </section>
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <h2 className="font-semibold">Deductions</h2>
              <p className="mt-1 text-xs text-slate-400">Attendance and advance recovery</p>
              <dl className="mt-4 space-y-2.5 text-sm">
                <Row label="Attendance deduction" value={inr(snapshot.attendanceDeduction)} />
                <Row label="Advance / loan deduction" value={inr(snapshot.advanceDeduction)} />
                <Row label="Other deductions" value={inr(snapshot.otherDeduction)} />
                <div className="border-t border-slate-100 pt-2.5">
                  <Row label="Total deductions" value={inr(snapshot.totalDeductions)} strong />
                </div>
              </dl>
            </section>
            <section className="rounded-2xl bg-[#0A0E1A] p-5 text-white shadow-sm">
              <p className="text-sm text-teal-100">Net payable salary</p>
              <p className="mt-2 text-3xl font-semibold tracking-tight">{inr(snapshot.netPay)}</p>
              <p className="mt-2 text-xs text-slate-300">
                Gross {inr(snapshot.grossPay)} − deductions {inr(snapshot.totalDeductions)}
              </p>
              <div className="mt-5 flex items-center justify-between gap-3 border-t border-white/10 pt-4">
                <div>
                  <p className="text-xs text-slate-400">Payment status</p>
                  <div className="mt-1"><Badge value={snapshot.paymentStatus} /></div>
                </div>
                {snapshot.receiptUrl ? (
                  <a className="text-sm font-semibold text-teal-300" href={snapshot.receiptUrl} target="_blank" rel="noreferrer">
                    View receipt
                  </a>
                ) : (
                  <span className="text-xs text-slate-400">Receipt pending</span>
                )}
              </div>
            </section>
          </div>

          <section className="mt-4 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="flex flex-col gap-1 border-b border-slate-100 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="font-semibold">Salary receipts & payslips</h2>
                <p className="mt-1 text-sm text-slate-500">Monthly salary records with receipts uploaded by the admin.</p>
              </div>
              <span className="text-xs text-slate-400">{payslips.length} record{payslips.length === 1 ? '' : 's'}</span>
            </div>
            <div className="overflow-x-auto">
              <table className="min-w-full text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                  <tr>
                    {['Month', 'Basic pay', 'Allowances', 'Deductions', 'Net pay', 'Payment status', 'Receipt', 'Payslip PDF'].map((heading) => (
                      <th key={heading} className="px-4 py-3 font-semibold">{heading}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {payslips.map((payslip) => (
                    <tr key={payslip._id} className="border-t border-slate-100">
                      <td className="px-4 py-3 font-medium whitespace-nowrap">{prettyMonth(payslip.month)}</td>
                      <td className="px-4 py-3">{inr(payslip.basicPay)}</td>
                      <td className="px-4 py-3">{inr((payslip.hra || 0) + (payslip.allowances || 0))}</td>
                      <td className="px-4 py-3 text-rose-700">{inr(payslip.totalDeductions)}</td>
                      <td className="px-4 py-3 font-semibold">{inr(payslip.netPay)}</td>
                      <td className="px-4 py-3"><Badge value={payslip.status} /></td>
                      <td className="px-4 py-3">
                        {payslip.receiptUrl ? (
                          <div className="flex items-center gap-3 whitespace-nowrap">
                            <a className="inline-flex items-center gap-1 font-semibold text-teal-700" href={payslip.receiptUrl} target="_blank" rel="noreferrer">
                              <FileText size={14} /> View
                            </a>
                            <a className="inline-flex items-center gap-1 font-semibold text-slate-600" href={payslip.receiptUrl} download={payslip.receiptName || ''}>
                              Download
                            </a>
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400">Not uploaded</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <button
                          type="button"
                          className="inline-flex items-center gap-1 whitespace-nowrap font-semibold text-teal-700"
                          onClick={() => generateSlip(payslip.month)}
                          disabled={slipBusy === payslip.month}
                        >
                          <Download size={14} /> {slipBusy === payslip.month ? 'Preparing…' : 'Generate'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {payslips.length === 0 && (
              <p className="px-5 py-8 text-sm text-slate-400">
                No payslips uploaded yet. Your live salary summary for {snapshot.monthLabel} is shown above.
              </p>
            )}
          </section>

          <div className="mt-4 grid gap-4 sm:grid-cols-3">
            <Info icon={Wallet} label="Salary template" value={data.employee?.salaryTemplate || '—'} />
            <Info icon={Banknote} label="Monthly salary" value={inr(data.employee?.salary)} />
            <Info icon={FileText} label="Employee ID" value={data.employee?.employeeId || '—'} />
          </div>
        </>
      )}

      {!snapshot && !loading && !error && <p className="text-sm text-slate-400">No salary data for this month.</p>}

      {preview && <SalarySlipModal preview={preview} onClose={() => setPreview(null)} />}
    </div>
  );
}

function Row({ label, value, strong }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <dt className={strong ? 'font-semibold text-slate-900' : 'text-slate-500'}>{label}</dt>
      <dd className={strong ? 'font-semibold text-slate-900' : 'font-medium text-slate-700'}>{value}</dd>
    </div>
  );
}

function Info({ icon: Icon, label, value }) {
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="rounded-xl bg-teal-50 p-2.5 text-teal-700">
        <Icon size={18} />
      </div>
      <div>
        <p className="text-xs text-slate-500">{label}</p>
        <p className="text-sm font-semibold text-slate-900">{value}</p>
      </div>
    </div>
  );
}
