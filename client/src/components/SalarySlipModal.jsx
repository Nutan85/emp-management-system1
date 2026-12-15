import { useMemo } from 'react';
import { Check, Download, Printer } from 'lucide-react';
import { Modal, btnGhost, btnPrimary } from './ui';
import { amountInWords, inr, prettyDate } from '../lib/format';
import {
  buildSalarySlipHtml,
  downloadSalarySlipPdf,
  employeeSignatureLine,
  printSalarySlipHtml,
  signatureTimestamp,
} from '../lib/salarySlip';

export default function SalarySlipModal({ preview, onClose }) {
  const signedAt = useMemo(() => signatureTimestamp(), [preview]);
  if (!preview?.slip) return null;
  const { slip, employee } = preview;
  const openingBalance = Number(slip.openingBalance ?? employee?.oldBalance ?? 0);
  const loanBalance = Number(employee?.loan || 0);
  const net = Number(slip.netPay || 0);
  const components = [
    ['Basic pay', slip.basicPay, slip.basicPay, null],
    ['House rent allowance', slip.hra, slip.hra, null],
    ['Other allowances', slip.allowances, slip.allowances, null],
    ['Overtime pay', slip.overtimePay, slip.overtimePay, null],
    ['Gross earnings', slip.grossPay, slip.grossPay, null, true],
    ['Attendance deduction', null, null, slip.attendanceDeduction],
    ['Advance / loan recovery', null, null, slip.advanceDeduction],
    ['Other deductions', null, null, slip.otherDeduction],
    ['Total deductions', null, null, slip.totalDeductions, true],
  ];
  const tiles = [
    ['Total days', slip.totalDaysInMonth ?? 0],
    ['Working days', slip.totalWorkingDays ?? 0],
    ['Present', slip.presentDays ?? 0],
    ['Paid leaves', slip.paidLeaves ?? 0],
    ['Absent', slip.absentDays ?? 0],
    ['Half day', slip.halfDays ?? 0],
    ['Late marks', slip.lateCount ?? 0],
    ['Late penalty', `${slip.latePenaltyAbsentDays ?? 0} day`],
    ['Qualified overtime', `${slip.overtimeHours ?? 0} h`],
    ['Per day rate', inr(slip.perDayRate)],
  ];

  function print() {
    printSalarySlipHtml(buildSalarySlipHtml({ slip, employee }));
  }

  return (
    <Modal title="Salary Slip Preview" onClose={onClose} wide>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-slate-900">{employee?.name}</p>
          <p className="text-xs text-slate-500">
            {slip.monthLabel || slip.month} · monthly salary slip
          </p>
        </div>
        <div className="flex gap-2">
          <button type="button" className={btnGhost} onClick={print}>
            <Printer size={15} /> Print
          </button>
          <button
            type="button"
            className={btnPrimary}
            onClick={() => downloadSalarySlipPdf({ slip, employee })}
          >
            <Download size={15} /> Download PDF
          </button>
        </div>
      </div>

      <div className="overflow-hidden border border-slate-300 bg-white text-slate-900">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-300 px-5 py-4">
          <div>
            <p className="text-base font-bold tracking-tight">KP Industries</p>
            <p className="text-[11px] text-slate-500">KP Technologies Pvt. Ltd. · Payroll department</p>
            <p className="mt-1 text-[10px] uppercase tracking-[0.16em] text-slate-400">Monthly salary slip</p>
          </div>
          <div className="text-right">
            <p className="text-sm font-bold uppercase tracking-[0.12em]">Salary Slip</p>
            <p className="text-sm font-semibold text-slate-700">{slip.monthLabel || slip.month}</p>
            <p className="text-[10px] text-slate-400">Generated {prettyDate(new Date())}</p>
          </div>
        </div>

        <div className="p-4 sm:p-5">
          <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-slate-500">Employee details</p>
          <div className="mt-2 grid border-l border-t border-slate-300 text-xs sm:grid-cols-2 lg:grid-cols-4">
            {[
              ['Employee name', employee?.name || '—'],
              ['Employee code', employee?.employeeId || '—'],
              ['Designation', employee?.designation || '—'],
              ['Department', employee?.department || '—'],
              ['Branch', employee?.branch || '—'],
              ['Date of joining', prettyDate(employee?.joiningDate)],
              ['Salary template', employee?.salaryTemplate || '—'],
              ['Payment status', slip.paymentStatus || 'Pending'],
            ].map(([label, value]) => (
              <div key={label} className="border-b border-r border-slate-300 px-3 py-2">
                <p className="text-[9px] font-semibold uppercase tracking-wide text-slate-500">{label}</p>
                <p className="mt-0.5 font-medium text-slate-900">{value}</p>
              </div>
            ))}
          </div>

          <p className="mt-4 text-[11px] font-bold uppercase tracking-[0.12em] text-slate-500">
            Attendance summary · {slip.monthLabel || slip.month}
          </p>
          <div className="mt-2 grid grid-cols-2 border-l border-t border-slate-300 text-xs sm:grid-cols-5">
            {tiles.map(([label, value]) => (
              <div key={label} className="border-b border-r border-slate-300 px-3 py-2">
                <p className="text-[9px] font-semibold uppercase tracking-wide text-slate-500">{label}</p>
                <p className="mt-0.5 font-semibold text-slate-900">{value}</p>
              </div>
            ))}
          </div>
          <p className="mt-1.5 text-[10px] text-slate-500">
            Shift 09:30 AM–06:30 PM · late after 10:00 AM · every 2 late marks = 0.5 absent day ·
            overtime only for at least 60 minutes after 06:30 PM with a reason.
          </p>

          <p className="mt-4 text-[11px] font-bold uppercase tracking-[0.12em] text-slate-500">
            Salary components
          </p>
          <div className="mt-2 overflow-x-auto">
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr className="bg-slate-100 text-[9px] uppercase tracking-wide text-slate-600">
                  <th className="border border-slate-300 px-2.5 py-1.5 text-left font-bold">Components</th>
                  <th className="border border-slate-300 px-2.5 py-1.5 text-right font-bold">Actual Salary</th>
                  <th className="border border-slate-300 px-2.5 py-1.5 text-right font-bold">Earned Salary</th>
                  <th className="border border-slate-300 px-2.5 py-1.5 text-right font-bold">Deduction</th>
                  <th className="border border-slate-300 px-2.5 py-1.5 text-right font-bold">Amount</th>
                </tr>
              </thead>
              <tbody>
                {components.map(([label, actual, earned, deduction, subtotal]) => {
                  const amount = earned ?? deduction ?? 0;
                  return (
                    <tr key={label} className={subtotal ? 'bg-slate-50 font-semibold' : ''}>
                      <td className="border border-slate-300 px-2.5 py-1.5">{label}</td>
                      <td className="border border-slate-300 px-2.5 py-1.5 text-right tabular-nums">{actual == null ? '—' : inr(actual)}</td>
                      <td className="border border-slate-300 px-2.5 py-1.5 text-right tabular-nums">{earned == null ? '—' : inr(earned)}</td>
                      <td className="border border-slate-300 px-2.5 py-1.5 text-right tabular-nums">{deduction == null ? '—' : inr(deduction)}</td>
                      <td className="border border-slate-300 px-2.5 py-1.5 text-right font-medium tabular-nums">{inr(amount)}</td>
                    </tr>
                  );
                })}
                <tr className="bg-slate-100 font-bold">
                  <td className="border border-slate-300 px-2.5 py-2" colSpan={4}>Net payable salary</td>
                  <td className="border border-slate-300 px-2.5 py-2 text-right tabular-nums">{inr(net)}</td>
                </tr>
              </tbody>
            </table>
          </div>

          <div className="mt-4 grid gap-3 sm:grid-cols-4">
            <div className="border border-slate-300 px-3 py-2">
              <p className="text-[9px] font-semibold uppercase tracking-wide text-slate-500">Net payable</p>
              <p className="mt-0.5 text-lg font-bold">{inr(net)}</p>
            </div>
            <div className="border border-slate-300 px-3 py-2">
              <p className="text-[9px] font-semibold uppercase tracking-wide text-slate-500">Payment status</p>
              <p className="mt-0.5 text-sm font-semibold">{slip.paymentStatus || 'Pending'}</p>
            </div>
            <div className="border border-slate-300 px-3 py-2">
              <p className="text-[9px] font-semibold uppercase tracking-wide text-slate-500">Opening balance</p>
              <p className="mt-0.5 text-sm font-semibold">{inr(openingBalance)}</p>
            </div>
            <div className="border border-slate-300 px-3 py-2">
              <p className="text-[9px] font-semibold uppercase tracking-wide text-slate-500">Loan balance</p>
              <p className="mt-0.5 text-sm font-semibold">{inr(loanBalance)}</p>
            </div>
          </div>

          <p className="mt-3 text-xs text-slate-700">
            <span className="font-semibold">Amount in words: </span>
            {amountInWords(net)}
          </p>

          <div className="mt-8">
            <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-slate-500">
              Digital signature verification
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="relative overflow-hidden rounded-xl border border-slate-300 bg-white px-4 py-3.5 break-inside-avoid">
                <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-slate-400">
                  Employee signature
                </p>
                <div className="mt-1.5 flex h-16 flex-col items-center justify-end pb-0.5">
                  <span className="text-[8px] font-semibold uppercase tracking-[0.1em] text-slate-300">
                    Sign here after print
                  </span>
                  <span className="mt-1 block h-0 w-4/5 border-b-[1.5px] border-slate-700" />
                </div>
                <p className="mt-1.5 text-sm font-bold text-slate-900">{employee?.name || 'Employee'}</p>
                <p className="text-[10px] font-medium text-slate-500">{employeeSignatureLine(employee)}</p>
                <p className="mt-0.5 text-[10px] text-slate-400">Signed on {signedAt}</p>
              </div>
              <div className="relative overflow-hidden rounded-xl border-2 border-[#16a34a]/35 bg-[#f0fdf4] px-4 py-3.5 break-inside-avoid">
                <div className="flex items-start gap-3">
                  <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-[#16a34a] text-white shadow-[0_0_0_4px_rgba(22,163,74,0.16)]">
                    <Check size={25} strokeWidth={3.5} />
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-extrabold tracking-tight text-[#15803d]">Signature valid</p>
                    <p className="mt-0.5 text-xs font-semibold text-[#14532d]">
                      Digitally signed by KP HR / Payroll
                    </p>
                    <p className="mt-0.5 text-[10px] font-medium text-emerald-800">
                      KP Industries • KP Technologies
                    </p>
                    <p className="mt-1 text-[10px] text-[#15803d]">Signed on {signedAt}</p>
                  </div>
                </div>
                <span className="pointer-events-none absolute -bottom-6 -right-6 h-20 w-20 rounded-full bg-[#16a34a]/5" />
              </div>
            </div>
          </div>
          <p className="mt-4 border-t border-dashed border-slate-300 pt-2 text-[10px] text-slate-500">
            KP Industries · KP Technologies Pvt. Ltd. · Payroll department · Computer-generated salary slip
          </p>
        </div>
      </div>
    </Modal>
  );
}
