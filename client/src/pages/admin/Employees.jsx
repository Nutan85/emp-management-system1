import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { LayoutGrid, List, Plus } from 'lucide-react';
import { api } from '../../api';
import { Alert, Avatar, Badge, Field, Modal, PageHeader, Spinner, btnDanger, btnGhost, btnPrimary, inputClass } from '../../components/ui';
import { inr } from '../../lib/format';

const EMPTY = {
  name: '',
  employeeCode: '',
  email: '',
  password: 'Employee@123',
  role: 'employee',
  managerId: '',
  designation: 'SERVICE ENGINEER',
  phone: '',
  salary: '',
  oldBalance: '',
  loan: '',
  deduction: '',
  branch: 'Mumbai HQ',
  location: '',
  department: 'Engineering',
  salaryTemplate: 'Standard Monthly',
  biometricDevice: 'BIO-MUM-01',
  status: 'Active',
};

export default function AdminEmployees() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [search, setSearch] = useState(params.get('q') || '');
  const [view, setView] = useState('grid');
  const [employees, setEmployees] = useState(null);
  const [managers, setManagers] = useState([]);
  const [filters, setFilters] = useState(null);
  const [branches, setBranches] = useState([]);
  const [addingBranch, setAddingBranch] = useState(false);
  const [newBranch, setNewBranch] = useState({ name: '', address: '', phone: '' });
  const [savingBranch, setSavingBranch] = useState(false);
  const [error, setError] = useState('');
  const [form, setForm] = useState(null);

  async function load(query = search) {
    try {
      const data = await api(`/employees?search=${encodeURIComponent(query)}`);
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
  }, [params]);

  function loadBranches() {
    return api('/settings/branches')
      .then((data) => setBranches((data.branches || []).filter((branch) => branch.isActive !== false)))
      .catch(() => {});
  }

  function onBranchChange(name) {
    const branch = branches.find((item) => item.name === name);
    setForm((prev) => ({
      ...prev,
      branch: name,
      location: branch?.address || prev.location,
    }));
  }

  async function saveQuickBranch() {
    if (!newBranch.name.trim() || savingBranch) return;
    setSavingBranch(true);
    setError('');
    try {
      const data = await api('/settings/branches', { method: 'POST', body: newBranch });
      await loadBranches();
      setBranches((prev) => (prev.some((item) => item._id === data.branch._id) ? prev : [...prev, data.branch]));
      setForm((prev) => ({
        ...prev,
        branch: data.branch.name,
        location: data.branch.address || prev.location,
      }));
      setAddingBranch(false);
      setNewBranch({ name: '', address: '', phone: '' });
    } catch (err) {
      setError(err.message);
    } finally {
      setSavingBranch(false);
    }
  }

  function edit(employee) {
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

  async function save(event) {
    event.preventDefault();
    setError('');
    try {
      if (form._id) {
        await api(`/employees/${form._id}`, { method: 'PUT', body: form });
      } else {
        await api('/employees', { method: 'POST', body: form });
      }
      setForm(null);
      load();
    } catch (err) {
      setError(err.message);
    }
  }

  async function remove(employee) {
    if (!window.confirm(`Remove ${employee.name} from the directory?`)) return;
    try {
      await api(`/employees/${employee._id}`, { method: 'DELETE' });
      load();
    } catch (err) {
      setError(err.message);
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
          <button type="button" className={btnPrimary} onClick={() => setForm({ ...EMPTY })}>
            <Plus size={16} /> Add Employee
          </button>
        }
      />
      <Alert>{error}</Alert>
      <div className="mt-4 flex flex-col gap-3 sm:flex-row">
        <input
          className={inputClass}
          placeholder="Search name, email, ID, designation"
          value={search}
          onChange={(event) => {
            setSearch(event.target.value);
            load(event.target.value);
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
                  <p className="truncate font-semibold">{employee.name}</p>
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
                <button type="button" className={btnDanger} onClick={() => remove(employee)}>Delete</button>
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
                    <p className="font-medium">{employee.name}</p>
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
                    <button type="button" className={btnGhost} onClick={() => edit(employee)}>Edit</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {form && (
        <Modal title={form._id ? 'Edit employee' : 'Add Employee'} onClose={() => setForm(null)} wide>
          <form onSubmit={save} className="grid gap-4 sm:grid-cols-2">
            <Field label="Name"><input className={inputClass} required value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} /></Field>
            <Field label="Email"><input className={inputClass} type="email" required value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} /></Field>
            <Field label="Employee code">
              <input
                className={inputClass}
                required={Boolean(form._id)}
                value={form.employeeCode}
                placeholder={form._id ? 'Employee code' : 'Leave blank to auto-generate'}
                onChange={(event) => setForm({ ...form, employeeCode: event.target.value })}
              />
            </Field>
            <Field label="Temporary password">
              <input
                className={inputClass}
                value={form.password}
                placeholder={form._id ? 'Leave blank to keep' : 'Employee@123'}
                onChange={(event) => setForm({ ...form, password: event.target.value })}
              />
            </Field>
            <Field label="Phone"><input className={inputClass} value={form.phone} onChange={(event) => setForm({ ...form, phone: event.target.value })} /></Field>
            <Field label="Designation">
              <input className={inputClass} value={form.designation} onChange={(event) => setForm({ ...form, designation: event.target.value })} list="designations" />
              <datalist id="designations">
                {['SERVICE ENGINEER', 'DESIGN ENGINEER', 'HR EXECUTIVE', 'ACCOUNTS EXECUTIVE'].map((item) => <option key={item} value={item} />)}
              </datalist>
            </Field>
            <Field label="Role">
              <select className={inputClass} value={form.role} onChange={(event) => setForm({ ...form, role: event.target.value })}>
                <option value="employee">Employee</option>
                <option value="manager">Manager</option>
                <option value="admin">Admin</option>
              </select>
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
            </Field>
            <Field label="Status">
              <select className={inputClass} value={form.status} onChange={(event) => setForm({ ...form, status: event.target.value })}>
                {['Active', 'Pending', 'Inactive'].map((status) => <option key={status}>{status}</option>)}
              </select>
            </Field>
            <Field label="Branch">
              <div className="flex gap-2">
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
                <button
                  type="button"
                  className={btnGhost}
                  onClick={() => setAddingBranch((open) => !open)}
                  title="Add a new branch"
                >
                  <Plus size={14} /> Branch
                </button>
              </div>
              {addingBranch && (
                <div className="mt-2 rounded-xl border border-teal-200 bg-teal-50/50 p-3">
                  <p className="mb-2 text-[11px] font-bold uppercase tracking-wide text-teal-700">New branch</p>
                  <div className="grid gap-2 sm:grid-cols-2">
                    <input
                      className={inputClass}
                      placeholder="Branch name *"
                      value={newBranch.name}
                      onChange={(event) => setNewBranch({ ...newBranch, name: event.target.value })}
                    />
                    <input
                      className={inputClass}
                      placeholder="Phone"
                      value={newBranch.phone}
                      onChange={(event) => setNewBranch({ ...newBranch, phone: event.target.value })}
                    />
                    <input
                      className={`${inputClass} sm:col-span-2`}
                      placeholder="Address (auto-fills work location)"
                      value={newBranch.address}
                      onChange={(event) => setNewBranch({ ...newBranch, address: event.target.value })}
                    />
                  </div>
                  <div className="mt-2 flex justify-end gap-2">
                    <button type="button" className={btnGhost} onClick={() => setAddingBranch(false)}>Cancel</button>
                    <button
                      type="button"
                      className={btnPrimary}
                      disabled={!newBranch.name.trim() || savingBranch}
                      onClick={saveQuickBranch}
                    >
                      {savingBranch ? 'Saving…' : 'Save branch'}
                    </button>
                  </div>
                </div>
              )}
            </Field>
            <Field label="Work location">
              <input
                className={inputClass}
                placeholder="Auto-filled from branch address"
                value={form.location || ''}
                onChange={(event) => setForm({ ...form, location: event.target.value })}
              />
            </Field>
            <Field label="Department">
              <input className={inputClass} value={form.department} list="departments" onChange={(event) => setForm({ ...form, department: event.target.value })} />
              <datalist id="departments">{filters?.departments?.map((item) => <option key={item} value={item} />)}</datalist>
            </Field>
            <Field label="Salary template">
              <input className={inputClass} value={form.salaryTemplate} list="templates" onChange={(event) => setForm({ ...form, salaryTemplate: event.target.value })} />
              <datalist id="templates">{filters?.templates?.map((item) => <option key={item} value={item} />)}</datalist>
            </Field>
            <Field label="Biometric device">
              <input className={inputClass} value={form.biometricDevice} list="devices" onChange={(event) => setForm({ ...form, biometricDevice: event.target.value })} />
              <datalist id="devices">{filters?.devices?.map((item) => <option key={item} value={item} />)}</datalist>
            </Field>
            <Field label="Payable salary"><input className={inputClass} type="number" min="0" value={form.salary} onChange={(event) => setForm({ ...form, salary: event.target.value })} /></Field>
            <Field label="Old balance"><input className={inputClass} type="number" value={form.oldBalance} onChange={(event) => setForm({ ...form, oldBalance: event.target.value })} /></Field>
            <Field label="Loan"><input className={inputClass} type="number" min="0" value={form.loan} onChange={(event) => setForm({ ...form, loan: event.target.value })} /></Field>
            <Field label="Deduction"><input className={inputClass} type="number" min="0" value={form.deduction} onChange={(event) => setForm({ ...form, deduction: event.target.value })} /></Field>
            <div className="sm:col-span-2 flex justify-end gap-2">
              <button type="button" className={btnGhost} onClick={() => setForm(null)}>Cancel</button>
              <button className={btnPrimary} type="submit">Save employee</button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
