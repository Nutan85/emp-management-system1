import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Download, Printer } from 'lucide-react';
import { api } from '../../api';
import { Badge, Modal, PageHeader, Spinner, btnGhost, btnPrimary, inputClass, labelClass } from '../../components/ui';
import { inr, prettyDate } from '../../lib/format';

const TYPES = [
  ['monthly-employee', 'Monthly Employee Report'],
  ['employeewise-deduction', 'Employeewise Detail Deduction Report'],
  ['attendance-summary', 'Attendance Summary Report'],
  ['leave-summary', 'Leave Report'],
  ['expense-summary', 'Expense Report'],
];

const MONTHLY_COLUMNS = [
  ['employeeId', 'Employee ID'],
  ['name', 'Name'],
  ['branch', 'Branch'],
  ['department', 'Department'],
  ['presentDays', 'Present'],
  ['absentDays', 'Absent'],
  ['halfDays', 'Half Day'],
  ['overtimeHours', 'Overtime (hrs)'],
  ['overtimePay', 'OT Pay'],
  ['monthlySalary', 'Monthly Salary'],
  ['actualSalary', 'Actual Salary'],
];

const currentMonth = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
};

export default function AdminReports() {
  const [filters, setFilters] = useState(null);
  const [query, setQuery] = useState({
    reportType: 'monthly-employee',
    month: currentMonth(),
    employeeId: '',
    managerId: '',
    branch: '',
    department: '',
  });
  const [report, setReport] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [downloadOpen, setDownloadOpen] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const requestSeq = useRef(0);

  useEffect(() => {
    api('/reports/filters').then(setFilters).catch((err) => setError(err.message));
  }, []);

  async function generate(event) {
    event?.preventDefault();
    const seq = ++requestSeq.current;
    setError('');
    setLoading(true);
    const params = new URLSearchParams();
    Object.entries(query).forEach(([key, value]) => {
      if (value && key !== 'reportType') params.set(key, value);
    });
    const endpoint = query.reportType === 'monthly-employee' ? '/reports/monthly' : '/reports';
    if (query.reportType !== 'monthly-employee') params.set('reportType', query.reportType);
    try {
      const data = await api(`${endpoint}?${params.toString()}`, { timeout: 25000 });
      if (seq !== requestSeq.current) return;
      if (!data || !Array.isArray(data.rows)) {
        throw new Error('The server returned an unexpected response. Please try again.');
      }
      setReport(data);
    } catch (err) {
      if (seq === requestSeq.current) setError(err.message || 'Failed to generate report');
    } finally {
      if (seq === requestSeq.current) setLoading(false);
    }
  }

  const isMonthly = report?.reportType === 'monthly-employee';

  function monthlyCsv() {
    const header = ['Employee ID', 'Name', 'Branch', 'Department', 'Present', 'Absent', 'Half Day', 'Overtime Hours', 'OT Pay', 'Monthly Salary', 'Actual Salary'];
    const esc = (value) => `"${String(value ?? '').replace(/"/g, '""')}"`;
    const lines = [
      `KP Industries - Monthly Employee Report`,
      `Report: Monthly Employee Attendance & Salary Report`,
      `Period: ${report.monthLabel}`,
      `Generated At: ${new Date().toLocaleString('en-IN')}`,
      '',
      header.join(','),
      ...(report.rows || []).map((row) =>
        [
          row.employeeId, row.name, row.branch, row.department,
          row.presentDays, row.absentDays, row.halfDays,
          row.overtimeHours, row.overtimePay, row.monthlySalary, row.actualSalary,
        ].map(esc).join(',')
      ),
      '',
      ['TOTALS', '', '', '', report.totals.presentDays, report.totals.absentDays, report.totals.halfDays, report.totals.overtimeHours, '', report.totals.monthlySalary, report.totals.actualSalary].map(esc).join(','),
    ];
    return lines.join('\n');
  }

  function downloadCsv() {
    const blob = new Blob(['\uFEFF' + monthlyCsv()], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `KP_Industries_Monthly_Report_${String(report.monthLabel || report.month || '').replace(/\s+/g, '_')}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    setDownloadOpen(false);
  }

  function downloadPdf() {
    setDownloadOpen(false);
    window.print();
  }

  return (
    <div>
      <PageHeader
        eyebrow="Insights"
        title="Report Section"
        subtitle="Filter payroll, attendance, leave, and expenses by employee, branch, department, and salary template."
      />
      {error && <p className="mb-4 text-sm text-rose-600">{error}</p>}
      <form onSubmit={generate} className="no-print grid gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm md:grid-cols-3">
        <Select label="Report Type" value={query.reportType} onChange={(value) => setQuery({ ...query, reportType: value })} options={TYPES} />
        {query.reportType === 'monthly-employee' && (
          <label>
            <span className={labelClass}>Month / Year</span>
            <input
              type="month"
              className={inputClass}
              value={query.month}
              onChange={(event) => setQuery({ ...query, month: event.target.value })}
            />
          </label>
        )}
        <Select
          label="Select Employee"
          value={query.employeeId}
          onChange={(value) => setQuery({ ...query, employeeId: value })}
          options={[['','All employees'], ...(filters?.employees || []).map((employee) => [employee._id, `${employee.name} (${employee.employeeId})`])]}
        />
        {filters?.managers?.length > 0 && (
          <Select
            label="Reporting Manager"
            value={query.managerId}
            onChange={(value) => setQuery({ ...query, managerId: value })}
            options={[['', 'All managers'], ...filters.managers.map((manager) => [manager._id, manager.name])]}
          />
        )}
        <Select label="Select Branch" value={query.branch} onChange={(value) => setQuery({ ...query, branch: value })} options={options(filters?.branches)} />
        <Select label="Select Department" value={query.department} onChange={(value) => setQuery({ ...query, department: value })} options={options(filters?.departments)} />
        <div className="md:col-span-3 flex flex-wrap items-center gap-3">
          <button className={btnPrimary} type="submit" disabled={loading}>
            {loading ? 'Generating…' : 'Generate report'}
          </button>
          {report && (
            <p className="text-xs text-slate-400">Click any column, row or KPI in the report below to open the preview.</p>
          )}
        </div>
      </form>

      {!report ? (
        error ? null : <Spinner />
      ) : (
        <div
          role="button"
          tabIndex={0}
          title="Click to open report preview"
          onClick={() => setPreviewOpen(true)}
          onKeyDown={(event) => { if (event.key === 'Enter') setPreviewOpen(true); }}
          className="mt-4 cursor-pointer rounded-2xl transition hover:ring-2 hover:ring-teal-500/30 focus:outline-none focus:ring-2 focus:ring-teal-500/40"
        >
          <ReportContent report={report} />
        </div>
      )}

      {report && previewOpen && (
        <Modal title="Report preview" onClose={() => setPreviewOpen(false)} xl>
          <div className="mb-3 flex flex-wrap items-center justify-end gap-2">
            <div className="relative">
              <button type="button" className={btnGhost} onClick={() => setDownloadOpen((open) => !open)}>
                <Download size={15} /> Download
              </button>
              {downloadOpen && (
                <div className="absolute right-0 top-full z-20 mt-1 w-44 overflow-hidden rounded-xl border border-slate-200 bg-white py-1 shadow-xl">
                  {isMonthly && (
                    <button type="button" onClick={downloadCsv} className="flex w-full px-3.5 py-2 text-left text-xs font-semibold text-slate-700 hover:bg-slate-50">
                      Excel / CSV (.csv)
                    </button>
                  )}
                  <button type="button" onClick={downloadPdf} className="flex w-full px-3.5 py-2 text-left text-xs font-semibold text-slate-700 hover:bg-slate-50">
                    PDF / Print
                  </button>
                </div>
              )}
            </div>
            <button type="button" className={btnGhost} onClick={() => window.print()}>
              <Printer size={15} /> Print
            </button>
          </div>
          <ReportContent report={report} />
        </Modal>
      )}

      {report && createPortal(
        <div id="report-print-root">
          <ReportContent report={report} />
        </div>,
        document.body
      )}
    </div>
  );
}

function ReportContent({ report }) {
  const isMonthly = report.reportType === 'monthly-employee';
  const kpis = isMonthly
    ? [
        ['Total Employees', report.totals.employees],
        ['Total Present Days', report.totals.presentDays],
        ['Total Absent Days', report.totals.absentDays],
        ['Total Half Days', report.totals.halfDays],
        ['Total Overtime Hours', report.totals.overtimeHours],
        ['Total Monthly Salary', inr(report.totals.monthlySalary)],
        ['Total Actual Payable', inr(report.totals.actualSalary)],
      ]
    : [];
  const columns = report?.rows?.[0] ? Object.keys(report.rows[0]) : [];

  if (!isMonthly) {
    return <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
          <table className="min-w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
              <tr>
                {columns.map((column) => (
                  <th key={column} className="px-4 py-3 font-semibold">{labelize(column)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {report.rows.map((row, index) => (
                <tr key={index} className="border-t border-slate-100">
                  {columns.map((column) => (
                    <td key={column} className="px-4 py-3 whitespace-nowrap">
                      {renderCell(column, row[column])}
                    </td>
                  ))}
                </tr>
              ))}
              {report.rows.length === 0 && (
                <tr><td className="px-4 py-8 text-slate-400" colSpan={Math.max(columns.length, 1)}>No rows for these filters.</td></tr>
              )}
            </tbody>
          </table>
        </div>
  }

  return (
    <>
          <div className="report-header-card rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex flex-wrap items-end justify-between gap-2">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-teal-700">KP Industries · KP Technologies</p>
                <h2 className="text-lg font-bold text-slate-900">Monthly Employee Attendance &amp; Salary Report</h2>
                <p className="mt-1 inline-block rounded-lg bg-teal-50 px-3 py-1 text-sm font-bold text-teal-800 ring-1 ring-inset ring-teal-600/20">
                  Period: {report.monthLabel}
                </p>
              </div>
              <p className="text-xs text-slate-400">Generated {new Date().toLocaleString('en-IN')}</p>
            </div>
          </div>

          <div className="report-kpi-grid mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-7">
            {kpis.map(([label, value]) => (
              <div key={label} className="min-w-0 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
                <p className="text-[10px] font-bold uppercase tracking-wide text-slate-400">{label}</p>
                <p className="mt-1 whitespace-nowrap text-base font-bold text-slate-900 sm:text-lg">{value}</p>
              </div>
            ))}
          </div>

          <div className="mt-4 overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
            <table className="w-full min-w-[1100px] text-left text-sm">
              <colgroup>
                <col style={{ width: '8%' }} />
                <col style={{ width: '15%' }} />
                <col style={{ width: '13%' }} />
                <col style={{ width: '11%' }} />
                <col style={{ width: '6%' }} />
                <col style={{ width: '6%' }} />
                <col style={{ width: '7%' }} />
                <col style={{ width: '7%' }} />
                <col style={{ width: '9%' }} />
                <col style={{ width: '9%' }} />
                <col style={{ width: '9%' }} />
              </colgroup>
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  {MONTHLY_COLUMNS.map(([key, label]) => (
                    <th key={key} className="px-4 py-3 font-semibold">{label}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {(report.rows || []).map((row, index) => (
                  <tr key={index} className="border-t border-slate-100">
                    {MONTHLY_COLUMNS.map(([key]) => (
                      <td key={key} className="px-4 py-3">
                        {['monthlySalary', 'actualSalary', 'overtimePay'].includes(key)
                          ? inr(row[key])
                          : key === 'overtimeHours'
                            ? row[key]
                            : row[key] ?? '—'}
                      </td>
                    ))}
                  </tr>
                ))}
                {report.totals && (
                  <tr className="border-t-2 border-slate-300 bg-slate-50 font-bold text-slate-800">
                    <td className="px-4 py-3" colSpan={4}>TOTALS</td>
                    <td className="px-4 py-3">{report.totals.presentDays}</td>
                    <td className="px-4 py-3">{report.totals.absentDays}</td>
                    <td className="px-4 py-3">{report.totals.halfDays}</td>
                    <td className="px-4 py-3">{report.totals.overtimeHours}</td>
                    <td className="px-4 py-3" />
                    <td className="px-4 py-3">{inr(report.totals.monthlySalary)}</td>
                    <td className="px-4 py-3">{inr(report.totals.actualSalary)}</td>
                  </tr>
                )}
                {(report.rows || []).length === 0 && (
                  <tr><td className="px-4 py-8 text-slate-400" colSpan={MONTHLY_COLUMNS.length}>No employees match these filters.</td></tr>
                )}
              </tbody>
            </table>
          </div>

          <p className="mt-3 text-[11px] text-slate-400">
            Actual Salary = Gross Pay (basic + HRA + allowances + overtime) − attendance deduction (absent/half-day/late) − approved advance installments − other deductions.
          </p>
        
    </>
  );
}

function options(list = []) {
  return [['', 'All'], ...list.map((item) => [item, item])];
}

function Select({ label, value, onChange, options: choices }) {
  return (
    <label>
      <span className={labelClass}>{label}</span>
      <select className={inputClass} value={value} onChange={(event) => onChange(event.target.value)}>
        {choices.map(([choiceValue, choiceLabel]) => (
          <option key={choiceValue || 'all'} value={choiceValue}>{choiceLabel}</option>
        ))}
      </select>
    </label>
  );
}

function labelize(value) {
  return value.replace(/([A-Z])/g, ' $1').replace(/^./, (char) => char.toUpperCase());
}

function renderCell(column, value) {
  if (['payable', 'oldBalance', 'deduction', 'loan', 'netPayable', 'amount'].includes(column)) return inr(value);
  if (['startDate', 'endDate'].includes(column)) return prettyDate(value);
  if (['status'].includes(column)) return <Badge value={value} />;
  return value ?? '—';
}
