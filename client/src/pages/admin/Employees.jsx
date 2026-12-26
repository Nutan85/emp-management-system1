import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { LayoutGrid, List, Plus } from 'lucide-react';
import { api } from '../../api';
import { Alert, Avatar, Badge, Field, Modal, PageHeader, Spinner, btnDanger, btnGhost, btnPrimary, inputClass, labelClass } from '../../components/ui';
import { inr } from '../../lib/format';
import { DESIGNATIONS } from '../../lib/designations';
import { useAuth } from '../../context/AuthContext';

const EMPTY = {
  name: '',
  employeeCode: '',
  email: '',
  password: 'Employee@123',
  role: '',
  managerId: '',
  designation: '',
  phone: '',
  salary: '',
  oldBalance: '',
  loan: '',
  deduction: '',
  branch: '',
  location: '',
  department: '',
  salaryTemplate: '',
  biometricDevice: '',
  age: '',
  dateOfBirth: '',
  aadharNumber: '',
  wifeName: '',
  wifeDateOfBirth: '',
  month: '',
  year: '',
  totalDaysInMonth: '',
  allowedLeave: '',
  leaveTaken: '',
  workedDays: '',
  perDayRate: '',
  ctc: '',
  status: 'Active',
};

const FIELD_WORKER = /helper|welder/i;
const SHEET_FIELDS = [
  ['age', 'Age'],
  ['dateOfBirth', 'Date of birth'],
  ['aadharNumber', 'Aadhar number'],
  ['wifeName', "Wife's name"],
  ['wifeDateOfBirth', "Wife's date of birth"],
  ['month', 'Month'],
  ['year', 'Year'],
  ['totalDaysInMonth', 'Total days in month'],
  ['allowedLeave', 'Allowed leave'],
  ['leaveTaken', 'Leave taken'],
  ['workedDays', 'Worked days'],
  ['perDayRate', 'Per day rate'],
  ['ctc', 'CTC'],
];

export default function AdminEmployees() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const canQuickAdd = user?.role === 'admin' || user?.role === 'manager';
  const [params] = useSearchParams();
  const [search, setSearch] = useState(params.get('q') || '');
  const [view, setView] = useState('grid');
  const [scope, setScope] = useState('active');
  const [employees, setEmployees] = useState(null);
  const [managers, setManagers] = useState([]);
  const [filters, setFilters] = useState(null);
  const [branches, setBranches] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [error, setError] = useState('');
  const [form, setForm] = useState(null);
  const [errors, setErrors] = useState({});
  const [confirm, setConfirm] = useState(null);
  const [quickAdd, setQuickAdd] = useState(null); // { kind: 'designation' | 'salary-template' | 'biometric-device' }
  const [quickAddName, setQuickAddName] = useState('');
  const [quickAddBusy, setQuickAddBusy] = useState(false);
  const [extraDesignations, setExtraDesignations] = useState([]);
  const [extraRoles, setExtraRoles] = useState([]);
  const [extraDevices, setExtraDevices] = useState([]);

  const QUICK_ADD_LABELS = {
    designation: { title: 'Add new designation', placeholder: 'e.g. QA Inspector', field: 'designation' },
    role: { title: 'Add new role', placeholder: 'e.g. Store Keeper', field: 'role' },
    'biometric-device': { title: 'Add new biometric device', placeholder: 'e.g. ZK Device 02', field: 'biometricDevice' },
  };

  async function load(query = search, nextScope = scope) {
    try {
      const suffix = nextScope === 'ex' ? '&scope=ex' : '';
      const data = await api(`/employees?search=${encodeURIComponent(query)}${suffix}`);
      setEmployees(data.employees);
    } catch (err) {
      setError(err.message);
    }
  }

  useEffect(() => {
    load(params.get('q') || '');
    setSearch(params.get('q') || '');
    api('/reports/filters').then(setFilters).catch(() => {});
    api('/employees?role=manager').then((data) => setManagers(data.employees)).catch(() => {});
    api('/settings/branches')
      .then((data) => setBranches((data.branches || []).filter((branch) => branch.isActive !== false)))
      .catch(() => {});
    api('/settings/departments')
      .then((data) => setDepartments((data.departments || []).filter((department) => department.isActive !== false).map((department) => department.name)))
      .catch(() => {});
    for (const kind of ['designation', 'role', 'biometric-device']) {
      api(`/settings/dropdown-options?kind=${kind}`)
        .then((data) => {
          const options = data.options || [];
          if (kind === 'designation') setExtraDesignations(options);
          if (kind === 'role') setExtraRoles(options);
          if (kind === 'biometric-device') setExtraDevices(options);
        })
        .catch(() => {});
    }
  }, [params]);

  function onBranchChange(name) {
    const branch = branches.find((item) => item.name === name);
    setForm((prev) => ({
      ...prev,
      branch: name,
      location: branch?.address || prev.location,
    }));
  }

  async function saveQuickAdd(event) {
    event.preventDefault();
    const name = quickAddName.trim();
    if (!name || !quickAdd) return;
    setQuickAddBusy(true);
    setError('');
    try {
      const { option } = await api('/settings/dropdown-options', {
        method: 'POST',
        body: { kind: quickAdd.kind, name },
      });
      const meta = QUICK_ADD_LABELS[quickAdd.kind];
      const setter = { designation: setExtraDesignations, role: setExtraRoles, 'biometric-device': setExtraDevices }[quickAdd.kind];
      setter((prev) => (prev.includes(option) ? prev : [...prev, option]));
      setForm((prev) => ({ ...prev, [meta.field]: option }));
      setQuickAdd(null);
      setQuickAddName('');
    } catch (err) {
      setError(err.message);
    } finally {
      setQuickAddBusy(false);
    }
  }

  function edit(employee) {
    setErrors({});
    setForm({
      ...EMPTY,
      ...employee,
      employeeCode: employee.employeeCode || employee.employeeId || '',
      role: employee.role || 'employee',
      managerId: employee.managerId ? String(employee.managerId) : '',
      password: '',
      salary: employee.salary,
      oldBalance: employee.oldBalance,
      loan: employee.loan,
      deduction: employee.deduction,
    });
  }

  function managerName(id) {
    return managers.find((manager) => manager._id === String(id))?.name || '—';
  }

  function isFieldWorker() {
    return ['helper', 'welder'].includes(String(form.role || '').toLowerCase()) || FIELD_WORKER.test(form.designation || '');
  }

  async function save(event) {
    event.preventDefault();
    setError('');
    const fieldErrors = {};
    if (!String(form.phone || '').trim()) fieldErrors.phone = 'Phone number is required';
    if (isFieldWorker() && !String(form.name || '').trim()) fieldErrors.name = 'Name is required';
    setErrors(fieldErrors);
    if (Object.keys(fieldErrors).length) return;
    const payload = { ...form };
    if (['helper', 'welder'].includes(String(payload.role || '').toLowerCase())) {
      if (!payload.designation) payload.designation = payload.role === 'helper' ? 'Helper' : 'Welder';
      payload.role = 'employee';
    }
    try {
      if (form._id) {
        await api(`/employees/${form._id}`, { method: 'PUT', body: payload });
      } else {
        await api('/employees', { method: 'POST', body: payload });
      }
      setForm(null);
      setErrors({});
      load();
    } catch (err) {
      setError(err.message);
    }
  }

  function changeScope(next) {
    setScope(next);
    load(search, next);
  }

  async function confirmAction() {
    const { type, employee } = confirm;
    try {
      await api(`/employees/${employee._id}/${type}`, { method: 'POST' });
      setConfirm(null);
      load();
    } catch (err) {
      setError(err.message);
      setConfirm(null);
    }
  }

  async function setStatus(employee, status) {
    try {
      await api(`/employees/${employee._id}`, { method: 'PUT', body: { status } });
      load();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div>
      <PageHeader
        eyebrow="People"
        title="Employee Directory"
        subtitle="Staff profiles, designation, balance, and activation status."
        actions={
          scope === 'ex' ? null : (
          <button type="button" className={btnPrimary} onClick={() => { setErrors({}); setForm({ ...EMPTY }); }}>
            <Plus size={16} /> Add Employee
          </button>
          )
        }
      />
      <Alert>{error}</Alert>
      <div className="mt-4 flex flex-col gap-3 sm:flex-row">
        <div className="inline-flex shrink-0 rounded-xl border border-slate-200 bg-white p-1 shadow-sm">
          {[['active', 'Active'], ['ex', 'Ex-Employees']].map(([value, label]) => (
            <button
              key={value}
              type="button"
              onClick={() => changeScope(value)}
              className={`rounded-lg px-4 py-2 text-sm font-semibold transition ${
                scope === value ? 'bg-teal-700 text-white shadow-sm' : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <input
          className={inputClass}
          placeholder={scope === 'ex' ? 'Search ex-employees…' : 'Search name, email, ID, designation'}
          value={search}
          onChange={(event) => {
            setSearch(event.target.value);
            load(event.target.value, scope);
          }}
        />
        <div className="flex gap-2">
          <button type="button" className={view === 'grid' ? btnPrimary : btnGhost} onClick={() => setView('grid')}><LayoutGrid size={16} /> Grid</button>
          <button type="button" className={view === 'list' ? btnPrimary : btnGhost} onClick={() => setView('list')}><List size={16} /> List</button>
        </div>
      </div>
      {!employees ? (
        <Spinner />
      ) : view === 'grid' ? (
        <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {employees.map((employee) => (
            <article
              key={employee._id}
              onClick={() => navigate(`/admin/employees/${employee._id}`)}
              className="cursor-pointer rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-teal-300 hover:shadow-md"
            >
              <div className="flex items-start gap-3">
                <Avatar name={employee.name} src={employee.profilePhoto} />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">
                    {employee.name}
                    {employee.isDemo && (
                      <span className="ml-1.5 inline-flex rounded-full bg-violet-50 px-2 py-0.5 align-middle text-[10px] font-bold uppercase tracking-wide text-violet-700 ring-1 ring-inset ring-violet-200">
                        Demo
                      </span>
                    )}
                  </p>
                  <p className="text-xs text-slate-400">{employee.employeeCode || employee.employeeId} · {employee.email}</p>
                  {employee.role !== 'employee' && (
                    <span className="mt-1 inline-flex rounded-full bg-teal-50 px-2 py-0.5 text-[11px] font-semibold capitalize text-teal-700 ring-1 ring-inset ring-teal-200">
                      {employee.role}
                    </span>
                  )}
                </div>
                <Badge value={employee.status} />
              </div>
              <p className="mt-4 text-xs font-semibold tracking-wide text-teal-700">{employee.designation}</p>
              <p className="text-sm text-slate-500">{employee.department} · {employee.branch}</p>
              {employee.location && (
                <p className="mt-0.5 truncate text-xs text-slate-400" title={employee.location}>{employee.location}</p>
              )}
              <p className="mt-2 text-xs text-slate-500">
                {employee.role === 'manager'
                  ? 'Manages a team'
                  : `Reports to: ${managerName(employee.managerId)}`}
              </p>
              <p className="mt-3 text-xl font-semibold">{inr(employee.balance)}</p>
              <p className="text-xs text-slate-400">Balance</p>
              <div className="mt-4 flex flex-wrap gap-2" onClick={(event) => event.stopPropagation()}>
                <select className={inputClass} value={employee.status} onChange={(event) => setStatus(employee, event.target.value)}>
                  {['Active', 'Pending', 'Inactive'].map((status) => <option key={status}>{status}</option>)}
                </select>
                <button type="button" className={btnGhost} onClick={() => edit(employee)}>Edit</button>
                {scope === 'ex' ? (
                  <button type="button" className={btnPrimary} onClick={() => setConfirm({ type: 'reactivate', employee })}>Reactivate</button>
                ) : (
                  <button type="button" className={btnDanger} onClick={() => setConfirm({ type: 'deactivate', employee })}>Deactivate</button>
                )}
              </div>
            </article>
          ))}
        </div>
      ) : (
        <div className="mt-4 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <table className="min-w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
              <tr>
                {['Employee', 'Designation', 'Branch', 'Reports to', 'Balance', 'Status', ''].map((heading) => (
                  <th key={heading} className="px-4 py-3 font-semibold">{heading}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {employees.map((employee) => (
                <tr
                  key={employee._id}
                  onClick={() => navigate(`/admin/employees/${employee._id}`)}
                  className="cursor-pointer border-t border-slate-100 transition hover:bg-slate-50"
                >
                  <td className="px-4 py-3">
                    <p className="font-medium">
                      {employee.name}
                      {employee.isDemo && (
                        <span className="ml-1.5 inline-flex rounded-full bg-violet-50 px-2 py-0.5 align-middle text-[10px] font-bold uppercase tracking-wide text-violet-700 ring-1 ring-inset ring-violet-200">
                          Demo
                        </span>
                      )}
                    </p>
                    <p className="text-xs text-slate-400">{employee.employeeCode || employee.employeeId}</p>
                  </td>
                  <td className="px-4 py-3">{employee.designation}</td>
                  <td className="px-4 py-3">{employee.branch}</td>
                  <td className="px-4 py-3">
                    {employee.role === 'manager' ? 'Manages a team' : managerName(employee.managerId)}
                  </td>
                  <td className="px-4 py-3">{inr(employee.balance)}</td>
                  <td className="px-4 py-3"><Badge value={employee.status} /></td>
                  <td className="px-4 py-3" onClick={(event) => event.stopPropagation()}>
                    <div className="flex gap-2">
                      <button type="button" className={btnGhost} onClick={() => edit(employee)}>Edit</button>
                      {scope === 'ex' ? (
                        <button type="button" className={btnPrimary} onClick={() => setConfirm({ type: 'reactivate', employee })}>Reactivate</button>
                      ) : (
                        <button type="button" className={btnDanger} onClick={() => setConfirm({ type: 'deactivate', employee })}>Deactivate</button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {confirm && (
        <Modal
          title={confirm.type === 'deactivate' ? 'Deactivate employee' : 'Reactivate employee'}
          onClose={() => setConfirm(null)}
        >
          <div className="space-y-4">
            <p className="text-sm text-slate-600">
              {confirm.type === 'deactivate' ? (
                <>
                  <span className="font-semibold text-slate-900">{confirm.employee.name}</span> will be moved to{' '}
                  <span className="font-semibold text-slate-900">Ex-Employees</span> and deactivated. They will be signed out,
                  hidden from the active directory and dropdowns, and can no longer log in. Their attendance, payroll and
                  report history stays intact, and you can reactivate them anytime from the Ex-Employees tab.
                </>
              ) : (
                <>
                  <span className="font-semibold text-slate-900">{confirm.employee.name}</span> will be restored to the active
                  directory with <span className="font-semibold text-slate-900">Active</span> status and can log in again.
                </>
              )}
            </p>
            <div className="flex justify-end gap-2">
              <button type="button" className={btnGhost} onClick={() => setConfirm(null)}>Cancel</button>
              <button
                type="button"
                className={confirm.type === 'deactivate' ? btnDanger : btnPrimary}
                onClick={confirmAction}
              >
                {confirm.type === 'deactivate' ? 'Deactivate' : 'Reactivate'}
              </button>
            </div>
          </div>
        </Modal>
      )}

      {form && (
        <Modal title={form._id ? 'Edit employee' : 'Add Employee'} onClose={() => setForm(null)} wide>
          <form onSubmit={save} className="grid gap-4 sm:grid-cols-2">
            <Field label="Name"><input className={inputClass} value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} /><ErrorText message={errors.name} /></Field>
            <Field label="Email"><input className={inputClass} type="email" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} /><ErrorText message={errors.email} /></Field>
            <Field label="Employee code">
              <input
                className={inputClass}
                value={form.employeeCode}
                placeholder={form._id ? 'Employee code' : 'Leave blank to auto-generate'}
                onChange={(event) => setForm({ ...form, employeeCode: event.target.value })}
              />
            </Field>
            <Field label="Temporary password">
              <input
                className={inputClass}
                value={form.password}
                placeholder={form._id ? 'Leave blank to keep' : 'Pre-filled default'}
                onChange={(event) => setForm({ ...form, password: event.target.value })}
              />
              <ErrorText message={errors.password} />
            </Field>
            <Field label="Phone"><input className={inputClass} value={form.phone} onChange={(event) => setForm({ ...form, phone: event.target.value })} /><ErrorText message={errors.phone} /></Field>
            <Field label="Designation">
              <div className="flex gap-1.5">
                <select className={`${inputClass} flex-1`} value={form.designation} onChange={(event) => setForm({ ...form, designation: event.target.value })}>
                  <option value="">Select…</option>
                  {[
                    ...DESIGNATIONS,
                    ...extraDesignations,
                    ...(form.designation && !DESIGNATIONS.includes(form.designation) && !extraDesignations.includes(form.designation) ? [form.designation] : []),
                  ].map((item) => (
                    <option key={item} value={item}>{item}</option>
                  ))}
                </select>
                {canQuickAdd && (
                  <button
                    type="button"
                    className={`${btnGhost} shrink-0 px-2.5`}
                    title="Add new designation"
                    onClick={() => { setQuickAdd({ kind: 'designation' }); setQuickAddName(''); }}
                  >
                    + Add
                  </button>
                )}
              </div>
              <ErrorText message={errors.designation} />
            </Field>
            <Field label="Role">
              <div className="flex gap-1.5">
                <select className={`${inputClass} flex-1`} value={form.role} onChange={(event) => setForm({ ...form, role: event.target.value })}>
                  <option value="">Select…</option>
                  {[
                    'employee',
                    'helper',
                    'welder',
                    'manager',
                    'admin',
                    ...extraRoles,
                    ...(form.role && !['employee', 'helper', 'welder', 'manager', 'admin'].includes(form.role) && !extraRoles.includes(form.role) ? [form.role] : []),
                  ].map((item) => (
                    <option key={item} value={item}>{item}</option>
                  ))}
                </select>
                {canQuickAdd && (
                  <button
                    type="button"
                    className={`${btnGhost} shrink-0 px-2.5`}
                    title="Add new role"
                    onClick={() => { setQuickAdd({ kind: 'role' }); setQuickAddName(''); }}
                  >
                    + Add
                  </button>
                )}
              </div>
            </Field>
            <Field label="Reporting manager">
              <select
                className={inputClass}
                value={form.managerId}
                disabled={form.role !== 'employee'}
                onChange={(event) => setForm({ ...form, managerId: event.target.value })}
              >
                <option value="">Unassigned (admin managed)</option>
                {managers.map((manager) => (
                  <option key={manager._id} value={manager._id}>
                    {manager.name} · {manager.designation} ({manager.employeeCode || manager.employeeId})
                  </option>
                ))}
              </select>
              <ErrorText message={errors.managerId} />
            </Field>
            <Field label="Status">
              <select className={inputClass} value={form.status} onChange={(event) => setForm({ ...form, status: event.target.value })}>
                {['Active', 'Pending', 'Inactive'].map((status) => <option key={status}>{status}</option>)}
              </select>
            </Field>
            <Field label="Branch">
              <select
                className={inputClass}
                value={form.branch}
                onChange={(event) => onBranchChange(event.target.value)}
              >
                <option value="">Select branch…</option>
                {[
                  ...branches.map((branch) => branch.name),
                  ...(form.branch && !branches.some((branch) => branch.name === form.branch) ? [form.branch] : []),
                ].map((name) => (
                  <option key={name} value={name}>{name}</option>
                ))}
              </select>
              <p className="mt-1 text-[11px] text-slate-400">Manage branches in Settings.</p>
              <ErrorText message={errors.branch} />
            </Field>
            <Field label="Work location">
              <input
                className={inputClass}
                placeholder="Auto-filled from branch address"
                value={form.location || ''}
                onChange={(event) => setForm({ ...form, location: event.target.value })}
              />
              <ErrorText message={errors.location} />
            </Field>
            <Field label="Department">
              <select
                className={inputClass}
                value={form.department}
                onChange={(event) => setForm({ ...form, department: event.target.value })}
              >
                <option value="">Select department…</option>
                {[
                  ...departments,
                  ...(form.department && !departments.includes(form.department) ? [form.department] : []),
                ].map((name) => (
                  <option key={name} value={name}>{name}</option>
                ))}
              </select>
              <p className="mt-1 text-[11px] text-slate-400">Manage departments in Settings.</p>
              <ErrorText message={errors.department} />
            </Field>
            <Field label="Salary template">
              <input className={inputClass} value={form.salaryTemplate} list="templates" onChange={(event) => setForm({ ...form, salaryTemplate: event.target.value })} />
              <datalist id="templates">{filters?.templates?.map((item) => <option key={item} value={item} />)}</datalist>
              <ErrorText message={errors.salaryTemplate} />
            </Field>
            <Field label="Biometric device">
              <div className="flex gap-1.5">
                <input className={`${inputClass} flex-1`} value={form.biometricDevice} list="devices" onChange={(event) => setForm({ ...form, biometricDevice: event.target.value })} />
                {canQuickAdd && (
                  <button
                    type="button"
                    className={`${btnGhost} shrink-0 px-2.5`}
                    title="Add new biometric device"
                    onClick={() => { setQuickAdd({ kind: 'biometric-device' }); setQuickAddName(''); }}
                  >
                    + Add
                  </button>
                )}
              </div>
              <datalist id="devices">{[...(filters?.devices || []), ...extraDevices].map((item) => <option key={item} value={item} />)}</datalist>
            </Field>
            <Field label="Payable salary"><input className={inputClass} type="number" min="0" value={form.salary} onChange={(event) => setForm({ ...form, salary: event.target.value })} /><ErrorText message={errors.salary} /></Field>
            <Field label="Old balance"><input className={inputClass} type="number" value={form.oldBalance} onChange={(event) => setForm({ ...form, oldBalance: event.target.value })} /><ErrorText message={errors.oldBalance} /></Field>
            <Field label="Loan"><input className={inputClass} type="number" min="0" value={form.loan} onChange={(event) => setForm({ ...form, loan: event.target.value })} /><ErrorText message={errors.loan} /></Field>
            <Field label="Deduction"><input className={inputClass} type="number" min="0" value={form.deduction} onChange={(event) => setForm({ ...form, deduction: event.target.value })} /><ErrorText message={errors.deduction} /></Field>
            <p className="sm:col-span-2 -mb-1 text-[11px] font-bold uppercase tracking-wide text-slate-400">Staff sheet fields (optional)</p>
            {SHEET_FIELDS.map(([key, label]) => (
              <Field key={key} label={label}>
                <input className={inputClass} value={form[key] || ''} onChange={(event) => setForm({ ...form, [key]: event.target.value })} />
              </Field>
            ))}
            <div className="sm:col-span-2 flex justify-end gap-2">
              <button type="button" className={btnGhost} onClick={() => setForm(null)}>Cancel</button>
              <button className={btnPrimary} type="submit">Save employee</button>
            </div>
          </form>
        </Modal>
      )}

      {quickAdd && (
        <Modal
          title={QUICK_ADD_LABELS[quickAdd.kind]?.title || 'Add new option'}
          onClose={() => setQuickAdd(null)}
        >
          <form onSubmit={saveQuickAdd} className="space-y-4">
            <label className="block">
              <span className={labelClass}>
                {QUICK_ADD_LABELS[quickAdd.kind]?.title || 'Name'}
              </span>
              <input
                className={inputClass}
                value={quickAddName}
                onChange={(event) => setQuickAddName(event.target.value)}
                placeholder={QUICK_ADD_LABELS[quickAdd.kind]?.placeholder || 'e.g. New option'}
                autoFocus
                required
              />
            </label>
            <div className="flex justify-end gap-2">
              <button type="button" className={btnGhost} onClick={() => setQuickAdd(null)}>Cancel</button>
              <button className={btnPrimary} type="submit" disabled={quickAddBusy}>
                {quickAddBusy ? 'Saving…' : 'Save & select'}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}

function ErrorText({ message }) {
  if (!message) return null;
  return <p className="mt-1 text-[11px] font-medium text-rose-600">{message}</p>;
}
