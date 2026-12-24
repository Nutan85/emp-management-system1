import { useEffect, useState } from 'react';
import { Building2, CheckCircle2, KeyRound, Landmark, Mail, MapPin, Pencil, Phone, Plus, Save, Trash2, Users } from 'lucide-react';
import { api } from '../../api';
import { Alert, Modal, PageHeader, Spinner, btnDanger, btnGhost, btnPrimary, inputClass } from '../../components/ui';
import { PasswordForm } from '../../components/PasswordChange';
import { resetPermissionsCache } from '../../lib/permissions';

const SECTIONS = [
  {
    title: 'Company identity',
    icon: Building2,
    fields: [
      ['companyName', 'Company name'],
      ['brandName', 'Brand / division name'],
      ['addressLine', 'Street / premises address'],
      ['city', 'City'],
      ['state', 'State'],
      ['pinCode', 'PIN code'],
      ['country', 'Country'],
      ['phone', 'Mobile / contact number'],
      ['email', 'Official email'],
      ['website', 'Website'],
      ['workingHours', 'Standard working hours'],
    ],
  },
  {
    title: 'Statutory & registrations',
    icon: Landmark,
    fields: [
      ['gstin', 'GSTIN'],
      ['pan', 'PAN'],
      ['tan', 'TAN'],
      ['cin', 'CIN'],
      ['pfCode', 'PF Code'],
      ['esicCode', 'ESIC Code'],
      ['ptRegistration', 'PT Registration'],
    ],
  },
  {
    title: 'Banking & payroll',
    icon: Landmark,
    fields: [
      ['bankName', 'Bank name'],
      ['accountHolderName', 'Account holder name'],
      ['accountNumber', 'Account number'],
      ['ifscCode', 'IFSC code'],
      ['upiId', 'UPI ID'],
      ['currency', 'Currency'],
      ['financialYear', 'Financial year'],
    ],
  },
];

const ALL_FIELDS = SECTIONS.flatMap((section) => section.fields.map(([key]) => key));

const EMPTY_BRANCH = { name: '', address: '', phone: '', email: '', overview: '', solutions: '' };

function BranchModal({ branch, onClose, onSaved }) {
  const [form, setForm] = useState({
    name: branch?.name || '',
    address: branch?.address || '',
    phone: branch?.phone || '',
    email: branch?.email || '',
    overview: branch?.overview || '',
    solutions: (branch?.solutions || []).join('\n'),
  });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const body = { ...form, solutions: form.solutions };
      if (branch?._id) {
        await api(`/settings/branches/${branch._id}`, { method: 'PUT', body });
      } else {
        await api('/settings/branches', { method: 'POST', body });
      }
      onSaved();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title={branch?._id ? 'Edit branch' : 'Add branch'} onClose={onClose} wide>
      <form onSubmit={submit} className="space-y-4">
        <Alert>{error}</Alert>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block sm:col-span-2">
            <span className="mb-1 block text-xs font-medium text-slate-500">Branch name</span>
            <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className={inputClass} required />
          </label>
          <label className="block sm:col-span-2">
            <span className="mb-1 block text-xs font-medium text-slate-500">Address</span>
            <input value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} className={inputClass} />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-slate-500">Phone</span>
            <input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className={inputClass} />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-slate-500">Email</span>
            <input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className={inputClass} />
          </label>
          <label className="block sm:col-span-2">
            <span className="mb-1 block text-xs font-medium text-slate-500">Overview / scope</span>
            <textarea rows={3} value={form.overview} onChange={(e) => setForm({ ...form, overview: e.target.value })} className={inputClass} />
          </label>
          <label className="block sm:col-span-2">
            <span className="mb-1 block text-xs font-medium text-slate-500">Solutions &amp; services (one per line)</span>
            <textarea rows={5} value={form.solutions} onChange={(e) => setForm({ ...form, solutions: e.target.value })} className={inputClass} />
          </label>
        </div>
        <div className="flex justify-end gap-2">
          <button type="button" className={btnGhost} onClick={onClose}>Cancel</button>
          <button type="submit" className={btnPrimary} disabled={busy}>{busy ? 'Saving…' : 'Save branch'}</button>
        </div>
      </form>
    </Modal>
  );
}

const EMPTY_DEPARTMENT = { name: '', code: '', description: '' };

function DepartmentModal({ department, onClose, onSaved }) {
  const [form, setForm] = useState({
    name: department?.name || '',
    code: department?.code || '',
    description: department?.description || '',
  });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      if (department?._id) {
        await api(`/settings/departments/${department._id}`, { method: 'PUT', body: form });
      } else {
        await api('/settings/departments', { method: 'POST', body: form });
      }
      onSaved();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title={department?._id ? 'Edit department' : 'Add department'} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <Alert>{error}</Alert>
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-slate-500">Department name</span>
          <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className={inputClass} required />
        </label>
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-slate-500">Code (optional)</span>
          <input value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} className={inputClass} />
        </label>
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-slate-500">Description (optional)</span>
          <textarea rows={3} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className={inputClass} />
        </label>
        <div className="flex justify-end gap-2">
          <button type="button" className={btnGhost} onClick={onClose}>Cancel</button>
          <button type="submit" className={btnPrimary} disabled={busy}>{busy ? 'Saving…' : 'Save department'}</button>
        </div>
      </form>
    </Modal>
  );
}

const PERMISSION_ROWS = [
  ['dashboard', 'Dashboard'],
  ['attendance', 'Attendance Management'],
  ['employees', 'Employee Directory'],
  ['reports', 'Report Section'],
  ['leaves', 'Leave Requests'],
  ['expenses', 'Expense Claims'],
  ['advances', 'Advance Requests'],
  ['payroll', 'Payroll'],
  ['tasks', 'Task Management'],
  ['dailyWork', 'Daily Work'],
  ['chat', 'Chat'],
  ['salaryTemplate', 'Salary Template'],
  ['settings', 'Settings'],
];

function PermissionsPanel() {
  const [matrix, setMatrix] = useState(null);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api('/settings/permissions')
      .then((data) => setMatrix(data.permissions))
      .catch((err) => setError(err.message));
  }, []);

  function toggle(role, key) {
    setSaved(false);
    setMatrix((prev) => ({
      ...prev,
      [role]: { ...prev[role], [key]: !prev[role][key] },
    }));
  }

  async function save() {
    setBusy(true);
    setError('');
    setSaved(false);
    try {
      const data = await api('/settings/permissions', { method: 'PUT', body: matrix });
      setMatrix(data.permissions);
      resetPermissionsCache();
      setSaved(true);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  if (!matrix && !error) return <Spinner />;

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-semibold text-slate-900">Module access</h2>
          <p className="mt-1 text-xs text-slate-500">
            Choose which modules Managers and Employees can open. Admin access is always unrestricted.
          </p>
        </div>
        <div className="flex items-center gap-3">
          {saved && <span className="text-sm font-medium text-emerald-700">Permissions saved</span>}
          <button type="button" className={btnPrimary} onClick={save} disabled={busy || !matrix}>
            <Save size={16} /> {busy ? 'Saving…' : 'Save permissions'}
          </button>
        </div>
      </div>
      <Alert>{error}</Alert>
      <div className="mt-4 overflow-x-auto">
        <table className="min-w-full text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-4 py-3 font-semibold">Module</th>
              <th className="px-4 py-3 text-center font-semibold">Manager</th>
              <th className="px-4 py-3 text-center font-semibold">Employee</th>
            </tr>
          </thead>
          <tbody>
            {PERMISSION_ROWS.map(([key, label]) => (
              <tr key={key} className="border-t border-slate-100">
                <td className="px-4 py-2.5 font-medium text-slate-800">{label}</td>
                {['manager', 'employee'].map((role) => (
                  <td key={role} className="px-4 py-2.5 text-center">
                    <input
                      type="checkbox"
                      className="h-4 w-4 accent-teal-700"
                      checked={Boolean(matrix?.[role]?.[key])}
                      onChange={() => toggle(role, key)}
                    />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export default function AdminSettings() {
  const [tab, setTab] = useState('general');
  const [settings, setSettings] = useState(null);
  const [form, setForm] = useState({});
  const [branches, setBranches] = useState(null);
  const [departments, setDepartments] = useState(null);
  const [branchModal, setBranchModal] = useState(null);
  const [deptModal, setDeptModal] = useState(null);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);

  function loadBranches() {
    return api('/settings/branches')
      .then((data) => setBranches(data.branches || []))
      .catch((err) => setError(err.message));
  }

  function loadDepartments() {
    return api('/settings/departments')
      .then((data) => setDepartments(data.departments || []))
      .catch((err) => setError(err.message));
  }

  useEffect(() => {
    api('/settings/company')
      .then((data) => {
        setSettings(data.settings);
        const next = {};
        ALL_FIELDS.forEach((key) => {
          next[key] = data.settings?.[key] ?? '';
        });
        setForm(next);
      })
      .catch((err) => setError(err.message));
    loadBranches();
    loadDepartments();
  }, []);

  function update(key, value) {
    setForm((prev) => ({ ...prev, [key]: value }));
    setSaved(false);
  }

  async function save(event) {
    event.preventDefault();
    setSaving(true);
    setError('');
    setSaved(false);
    try {
      const data = await api('/settings/company', { method: 'PUT', body: form });
      setSettings(data.settings);
      setSaved(true);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function removeBranch(branch) {
    if (!window.confirm(`Delete "${branch.name}"?`)) return;
    try {
      await api(`/settings/branches/${branch._id}`, { method: 'DELETE' });
      await loadBranches();
    } catch (err) {
      setError(err.message);
    }
  }

  async function removeDepartment(department) {
    if (!window.confirm(`Delete "${department.name}"?`)) return;
    try {
      await api(`/settings/departments/${department._id}`, { method: 'DELETE' });
      await loadDepartments();
    } catch (err) {
      setError(err.message);
    }
  }

  if (!settings && !error) return <Spinner />;

  const fullAddress = [settings?.addressLine, settings?.city, settings?.state, settings?.pinCode, settings?.country]
    .filter(Boolean)
    .join(', ');

  return (
    <div>
      <PageHeader
        eyebrow="Administration"
        title="Settings"
        subtitle="Company details, branches, departments, permissions and organization settings — used across offer letters, documents and payroll."
      />

      <div className="mb-4 inline-flex rounded-xl border border-slate-200 bg-white p-1 shadow-sm">
        {[['general', 'General'], ['permissions', 'Permissions']].map(([value, label]) => (
          <button
            key={value}
            type="button"
            onClick={() => setTab(value)}
            className={`rounded-lg px-4 py-2 text-sm font-semibold transition ${
              tab === value ? 'bg-teal-700 text-white shadow-sm' : 'text-slate-600 hover:bg-slate-50'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'permissions' ? (
        <PermissionsPanel />
      ) : (
      <>
      {settings && (
        <div className="mb-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-start gap-4">
              <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-teal-700 text-lg font-bold text-white">
                {(settings.companyName || 'KP').slice(0, 2).toUpperCase()}
              </span>
              <div>
                <p className="text-lg font-semibold text-slate-900">{settings.companyName}</p>
                <p className="text-sm text-slate-500">{settings.brandName}</p>
                <p className="mt-1 text-sm text-slate-600">{fullAddress}</p>
                <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
                  {settings.phone && (
                    <span className="inline-flex items-center gap-1"><Phone size={12} /> {settings.phone}</span>
                  )}
                  {settings.email && (
                    <span className="inline-flex items-center gap-1"><Mail size={12} /> {settings.email}</span>
                  )}
                  {settings.website && <span>{settings.website}</span>}
                </div>
              </div>
            </div>
            <div className="text-right text-xs text-slate-400">
              <p>{settings.workingHours}</p>
            </div>
          </div>
        </div>
      )}

      <form onSubmit={save} className="space-y-4">
        {SECTIONS.map((section) => {
          const Icon = section.icon;
          return (
            <section key={section.title} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <h2 className="flex items-center gap-2 font-semibold text-slate-900">
                <Icon size={17} className="text-teal-700" /> {section.title}
              </h2>
              <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {section.fields.map(([key, label]) => (
                  <label key={key} className="block">
                    <span className="mb-1 block text-xs font-medium text-slate-500">{label}</span>
                    <input
                      value={form[key] ?? ''}
                      onChange={(event) => update(key, event.target.value)}
                      className={inputClass}
                    />
                  </label>
                ))}
              </div>
            </section>
          );
        })}

        <div className="flex flex-wrap items-center gap-3">
          <button type="submit" disabled={saving || !settings} className={btnPrimary}>
            <Save size={16} /> {saving ? 'Saving…' : 'Save settings'}
          </button>
          {saved && (
            <span className="inline-flex items-center gap-1.5 text-sm font-medium text-emerald-700">
              <CheckCircle2 size={16} /> Settings saved
            </span>
          )}
        </div>
        <Alert>{error}</Alert>
      </form>

      <section className="mt-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 font-semibold text-slate-900">
              <MapPin size={17} className="text-teal-700" /> Branches
            </h2>
            <p className="mt-1 text-xs text-slate-500">Company branches and their service scope.</p>
          </div>
          <button type="button" className={btnPrimary} onClick={() => setBranchModal({ ...EMPTY_BRANCH })}>
            <Plus size={16} /> Add branch
          </button>
        </div>

        <div className="mt-4 space-y-3">
          {branches === null && <Spinner />}
          {branches?.length === 0 && <p className="text-sm text-slate-400">No branches yet.</p>}
          {branches?.map((branch) => (
            <div key={branch._id} className="rounded-2xl border border-slate-200 bg-slate-50/60 p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-semibold text-slate-900">{branch.name}</p>
                  {branch.address && <p className="mt-0.5 text-sm text-slate-600">{branch.address}</p>}
                  <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
                    {branch.phone && <span className="inline-flex items-center gap-1"><Phone size={11} /> {branch.phone}</span>}
                    {branch.email && <span className="inline-flex items-center gap-1"><Mail size={11} /> {branch.email}</span>}
                  </div>
                </div>
                <div className="flex shrink-0 gap-2">
                  <button type="button" className={btnGhost} onClick={() => setBranchModal(branch)}>
                    <Pencil size={14} /> Edit
                  </button>
                  <button type="button" className={btnDanger} onClick={() => removeBranch(branch)}>
                    <Trash2 size={14} /> Delete
                  </button>
                </div>
              </div>
              {branch.overview && <p className="mt-3 text-sm text-slate-600">{branch.overview}</p>}
              {branch.solutions?.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {branch.solutions.map((solution) => (
                    <span key={solution} className="rounded-full bg-teal-50 px-2.5 py-1 text-[11px] font-medium text-teal-800 ring-1 ring-inset ring-teal-600/15">
                      {solution}
                    </span>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      </section>

      <section className="mt-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 font-semibold text-slate-900">
              <Users size={17} className="text-teal-700" /> Departments
            </h2>
            <p className="mt-1 text-xs text-slate-500">Departments used in the employee directory and report filters.</p>
          </div>
          <button type="button" className={btnPrimary} onClick={() => setDeptModal({ ...EMPTY_DEPARTMENT })}>
            <Plus size={16} /> Add department
          </button>
        </div>

        <div className="mt-4 space-y-3">
          {departments === null && <Spinner />}
          {departments?.length === 0 && <p className="text-sm text-slate-400">No departments yet.</p>}
          {departments?.map((department) => (
            <div key={department._id} className="flex flex-wrap items-start justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50/60 p-4">
              <div className="min-w-0">
                <p className="font-semibold text-slate-900">
                  {department.name}
                  {department.code && <span className="ml-2 text-xs font-medium text-slate-400">{department.code}</span>}
                </p>
                {department.description && <p className="mt-0.5 text-sm text-slate-600">{department.description}</p>}
              </div>
              <div className="flex shrink-0 gap-2">
                <button type="button" className={btnGhost} onClick={() => setDeptModal(department)}>
                  <Pencil size={14} /> Edit
                </button>
                <button type="button" className={btnDanger} onClick={() => removeDepartment(department)}>
                  <Trash2 size={14} /> Delete
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="mt-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="flex items-center gap-2 font-semibold text-slate-900">
          <KeyRound size={17} className="text-teal-700" /> Security
        </h2>
        <p className="mt-1 text-xs text-slate-500">Change the password for your admin account.</p>
        <div className="mt-4 max-w-md">
          <PasswordForm />
        </div>
      </section>
      </>
      )}

      {deptModal && (
        <DepartmentModal
          department={deptModal._id ? deptModal : null}
          onClose={() => setDeptModal(null)}
          onSaved={async () => {
            setDeptModal(null);
            await loadDepartments();
          }}
        />
      )}

      {branchModal && (
        <BranchModal
          branch={branchModal._id ? branchModal : null}
          onClose={() => setBranchModal(null)}
          onSaved={async () => {
            setBranchModal(null);
            await loadBranches();
          }}
        />
      )}
    </div>
  );
}
