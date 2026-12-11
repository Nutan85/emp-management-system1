import { useEffect, useState } from 'react';
import { api } from '../../api';
import { Badge, PageHeader, Spinner, btnPrimary, inputClass, labelClass } from '../../components/ui';
import { inr, prettyDate } from '../../lib/format';

const TYPES = [
  ['employeewise-deduction', 'Employeewise Detail Deduction Report'],
  ['attendance-summary', 'Attendance Summary Report'],
  ['leave-summary', 'Leave Report'],
  ['expense-summary', 'Expense Report'],
];

export default function AdminReports() {
  const [filters, setFilters] = useState(null);
  const [query, setQuery] = useState({
    reportType: 'employeewise-deduction',
    employeeId: '',
    managerId: '',
    branch: '',
    department: '',
    biometricDevice: '',
    salaryTemplate: '',
  });
  const [report, setReport] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api('/reports/filters').then(setFilters).catch((err) => setError(err.message));
  }, []);

  async function generate(event) {
    event?.preventDefault();
    const params = new URLSearchParams();
    Object.entries(query).forEach(([key, value]) => {
      if (value) params.set(key, value);
    });
    try {
      setReport(await api(`/reports?${params.toString()}`));
    } catch (err) {
      setError(err.message);
    }
  }

  useEffect(() => {
    if (filters) generate();
  }, [filters]);

  const columns = report?.rows?.[0] ? Object.keys(report.rows[0]) : [];

  return (
    <div>
      <PageHeader
        eyebrow="Insights"
        title="Report Section"
        subtitle="Filter payroll, attendance, leave, and expenses by employee, branch, department, device, and salary template."
      />
      {error && <p className="mb-4 text-sm text-rose-600">{error}</p>}
      <form onSubmit={generate} className="grid gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm md:grid-cols-3">
        <Select label="Report Type" value={query.reportType} onChange={(value) => setQuery({ ...query, reportType: value })} options={TYPES} />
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
        <Select label="Select Biometric Device" value={query.biometricDevice} onChange={(value) => setQuery({ ...query, biometricDevice: value })} options={options(filters?.devices)} />
        <Select label="Select Salary Template" value={query.salaryTemplate} onChange={(value) => setQuery({ ...query, salaryTemplate: value })} options={options(filters?.templates)} />
        <div className="md:col-span-3">
          <button className={btnPrimary} type="submit">Generate report</button>
        </div>
      </form>
      {!report ? (
        <Spinner />
      ) : (
        <div className="mt-4 overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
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
      )}
    </div>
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
