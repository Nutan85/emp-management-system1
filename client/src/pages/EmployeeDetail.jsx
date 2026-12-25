import { useEffect, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Banknote,
  CalendarDays,
  ChevronRight,
  ClipboardList,
  Download,
  FileText,
  ListChecks,
  Plane,
  Receipt,
  Upload,
  Wallet,
} from 'lucide-react';
import { api } from '../api';
import { DESIGNATIONS } from '../lib/designations';
import SalarySlipModal from '../components/SalarySlipModal';
import { useAuth } from '../context/AuthContext';
import {
  Alert,
  Avatar,
  Badge,
  Field,
  Modal,
  PageHeader,
  Spinner,
  btnDanger,
  btnGhost,
  btnPrimary,
  inputClass,
  labelClass,
} from '../components/ui';
import {
  currentMonthInput,
  inr,
  maskAadhaar,
  maskAccount,
  maskPan,
  prettyDate,
  prettyMonth,
  todayInput,
} from '../lib/format';

const PANEL_TITLES = {
  attendance: 'Attendance & edit log',
  daily: 'Daily work logs',
  tasks: 'Assigned tasks',
  leaves: 'Leave requests & balance',
  advances: 'Advance / loan requests',
  expenses: 'Expense claims',
  payroll: 'Pay salary & receipts',
  slip: 'Salary slip PDF report',
  edit: 'Edit employee details',
};

function assignerOf(task) {
  return task.assignedByName || task.assignedBy?.name || 'Not recorded';
}

function Detail({ label, value }) {
  return (
    <div>
      <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">{label}</p>
      <p className="mt-0.5 break-words text-sm text-slate-800">{value || '—'}</p>
    </div>
  );
}

export default function EmployeeDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';
  const listPath = pathname.startsWith('/manager') ? '/manager/team' : '/admin/employees';

  const [detail, setDetail] = useState(null);
  const [error, setError] = useState('');
  const [managers, setManagers] = useState([]);
  const [month, setMonth] = useState(currentMonthInput());
  const [slipMonth, setSlipMonth] = useState(currentMonthInput());
  const [panel, setPanel] = useState(null);
  const [panelData, setPanelData] = useState(null);
  const [panelError, setPanelError] = useState('');
  const [panelBusy, setPanelBusy] = useState('');
  const [slipBusy, setSlipBusy] = useState(false);
  const [slipPreview, setSlipPreview] = useState(null);
  const [reveal, setReveal] = useState(false);
  const [form, setForm] = useState(null);
  const [payFile, setPayFile] = useState(null);
  const [attForm, setAttForm] = useState({
    date: todayInput(),
    status: 'Present',
    punchInTime: '09:00 AM',
    punchOutTime: '06:00 PM',
    totalHours: '',
    breakHours: '00h 30m',
  });

  async function load() {
    try {
      setDetail(await api(`/employees/${id}`));
    } catch (err) {
      setError(err.message);
    }
  }

  useEffect(() => {
    load();
    if (isAdmin) {
      api('/employees?role=manager').then((data) => setManagers(data.employees)).catch(() => {});
    }
  }, [id]);

  async function fetchPanel(kind) {
    setPanelError('');
    try {
      if (kind === 'attendance') setPanelData(await api(`/attendance/logs/${id}`));
      else if (kind === 'daily') setPanelData(await api(`/daily-work?employeeId=${id}`));
      else if (kind === 'tasks') setPanelData(await api(`/tasks?employeeId=${id}`));
      else if (kind === 'leaves') setPanelData(await api(`/leaves?employeeId=${id}`));
      else if (kind === 'advances') setPanelData(await api(`/advances?employeeId=${id}`));
      else if (kind === 'expenses') setPanelData(await api(`/expenses?employeeId=${id}`));
      else if (kind === 'payroll') setPanelData(await api(`/payroll?month=${encodeURIComponent(month)}&employeeId=${id}`));
    } catch (err) {
      setPanelError(err.message);
    }
  }

  function openPanel(kind) {
    setPanel(kind);
    setPanelData(null);
    setPanelError('');
    setPanelBusy('');
    setPayFile(null);
    if (kind === 'slip') {
      setSlipMonth(month);
    } else if (kind === 'edit') {
      openEdit();
    } else {
      fetchPanel(kind);
    }
  }

  function openEdit() {
    const employee = detail.employee;
    setForm({
      name: employee.name,
      employeeCode: employee.employeeCode || employee.employeeId,
      email: employee.email,
      designation: employee.designation,
      department: employee.department,
      branch: employee.branch,
      salaryTemplate: employee.salaryTemplate,
      biometricDevice: employee.biometricDevice,
      phone: employee.phone || '',
      altPhone: employee.altPhone || '',
      address: employee.address || '',
      emergencyContactName: employee.emergencyContactName || '',
      emergencyContactPhone: employee.emergencyContactPhone || '',
      bankName: employee.bankName || '',
      accountHolderName: employee.accountHolderName || '',
      accountNumber: employee.accountNumber || '',
      ifscCode: employee.ifscCode || '',
      upiId: employee.upiId || '',
      panNumber: employee.panNumber || '',
      aadhaarNumber: employee.aadhaarNumber || '',
      joiningDate: employee.joiningDate ? String(employee.joiningDate).slice(0, 10) : '',
      managerId: employee.managerId ? String(employee.managerId) : '',
      salary: employee.salary || 0,
      oldBalance: employee.oldBalance || 0,
      loan: employee.loan || 0,
      deduction: employee.deduction || 0,
      status: employee.status,
      password: '',
    });
  }

  async function saveEdit(event) {
    event.preventDefault();
    setPanelBusy('save');
    setPanelError('');
    try {
      await api(`/employees/${id}`, { method: 'PUT', body: form });
      setPanel(null);
      await load();
    } catch (err) {
      setPanelError(err.message);
    } finally {
      setPanelBusy('');
    }
  }

  async function toggleStatus() {
    const next = detail.employee.status === 'Active' ? 'Inactive' : 'Active';
    try {
      await api(`/employees/${id}`, { method: 'PUT', body: { status: next } });
      await load();
    } catch (err) {
      setError(err.message);
    }
  }

  async function removeEmployee() {
    if (!window.confirm(`Remove ${detail.employee.name} from the directory?`)) return;
    try {
      await api(`/employees/${id}`, { method: 'DELETE' });
      navigate(listPath);
    } catch (err) {
      setError(err.message);
    }
  }

  async function decide(kind, recordId, status) {
    let remark = '';
    if (status === 'Rejected') {
      remark = window.prompt('Reason for rejection') || '';
      if (!remark.trim()) return;
    }
    setPanelBusy(recordId);
    setPanelError('');
    try {
      await api(`/${kind}/${recordId}/status`, { method: 'PATCH', body: { status, remark } });
      await Promise.all([fetchPanel(kind), load()]);
    } catch (err) {
      setPanelError(err.message);
    } finally {
      setPanelBusy('');
    }
  }

  async function saveAttendance(event) {
    event.preventDefault();
    setPanelBusy('attendance');
    setPanelError('');
    try {
      await api('/attendance/log', { method: 'PUT', body: { employeeId: id, ...attForm } });
      await Promise.all([fetchPanel('attendance'), load()]);
    } catch (err) {
      setPanelError(err.message);
    } finally {
      setPanelBusy('');
    }
  }

  async function uploadReceipt(event) {
    event.preventDefault();
    if (!payFile) {
      setPanelError('Choose a receipt image or PDF');
      return;
    }
    setPanelBusy('receipt');
    setPanelError('');
    try {
      const formData = new FormData();
      formData.append('receipt', payFile);
      formData.append('month', month);
      await api(`/payroll/${id}/receipt`, { method: 'POST', formData });
      setPayFile(null);
      await fetchPanel('payroll');
    } catch (err) {
      setPanelError(err.message);
    } finally {
      setPanelBusy('');
    }
  }

  async function changePayrollStatus(row, status) {
    setPanelError('');
    try {
      await api(`/payroll/${row.payrollId}/status`, { method: 'PATCH', body: { status } });
      await fetchPanel('payroll');
    } catch (err) {
      setPanelError(err.message);
    }
  }

  async function generateReport(targetMonth) {
    setSlipBusy(true);
    setPanelError('');
    setError('');
    try {
      const payload = await api(`/payroll/employee/${id}/slip?month=${encodeURIComponent(targetMonth)}`);
      if (!payload?.slip) throw new Error('Salary slip data is not available for this month');
      setSlipPreview({ slip: payload.slip, employee: payload.employee });
    } catch (err) {
      setPanelError(err.message);
      setError(err.message);
    } finally {
      setSlipBusy(false);
    }
  }

  if (!detail) {
    return (
      <div>
        <Alert>{error}</Alert>
        <Spinner />
      </div>
    );
  }

  const employee = detail.employee;
  const summary = detail.summary;
  const advanceOutstanding = summary.advances.approvedTotal;
  const leaveRemaining = summary.leaves.reduce((total, item) => total + item.remaining, 0);
  const canSlip = employee.role !== 'manager';

  const actions = [
    ['attendance', 'Attendance & edit', summary.today ? `Today: ${summary.today.status}` : 'Punch logs & corrections', CalendarDays],
    ['daily', 'Daily work logs', 'Daily submissions & reviews', ClipboardList],
    ['tasks', 'Assigned tasks', `${summary.tasks.pending} pending · ${summary.tasks.inProgress} in progress`, ListChecks],
    ['leaves', 'Leave requests', `${leaveRemaining} days remaining`, Plane],
    ['advances', 'Advances & loans', `${inr(advanceOutstanding)} outstanding`, Banknote],
    ['expenses', 'Expense claims', `${summary.expenses.pending} pending approval`, Receipt],
    ...(canSlip
      ? [
          ['payroll', 'Pay salary & receipts', `This month: ${summary.payroll.status}`, Wallet],
          ['slip', 'Salary slip report', 'Download / print PDF', FileText],
        ]
      : []),
  ];

  const mask = (value, helper) => (reveal ? value : helper(value || ''));

  return (
    <div>
      <button type="button" className={btnGhost} onClick={() => navigate(listPath)}>
        <ArrowLeft size={16} /> Back to directory
      </button>
      <Alert>{error}</Alert>

      <section className="mt-4 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
          <div className="flex gap-4">
            <Avatar name={employee.name} src={employee.profilePhoto} size="h-16 w-16" />
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl font-semibold text-slate-900">{employee.name}</h1>
                <Badge value={employee.status} />
                {employee.role === 'manager' && (
                  <span className="inline-flex rounded-full bg-teal-50 px-2.5 py-1 text-[11px] font-semibold text-teal-700 ring-1 ring-inset ring-teal-200">
                    Manager
                  </span>
                )}
              </div>
              <p className="mt-1 text-sm text-slate-500">{employee.designation} · {employee.department}</p>
              <p className="mt-0.5 text-xs text-slate-400">Code {employee.employeeCode || employee.employeeId} · {employee.email}</p>
              <p className="text-xs text-slate-400">
                {employee.phone || 'No phone'} {employee.altPhone ? `· Alt ${employee.altPhone}` : ''}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {isAdmin && (
              <>
                <button type="button" className={btnGhost} onClick={toggleStatus}>
                  {employee.status === 'Active' ? 'Mark inactive' : 'Mark active'}
                </button>
                <button type="button" className={btnGhost} onClick={() => openPanel('edit')}>Edit</button>
                <button type="button" className={btnDanger} onClick={removeEmployee}>Delete</button>
              </>
            )}
            {canSlip && (
              <button type="button" className={btnPrimary} onClick={() => generateReport(slipMonth)} disabled={slipBusy}>
                <Download size={16} /> {slipBusy ? 'Preparing…' : 'Generate salary report (PDF)'}
              </button>
            )}
          </div>
        </div>

        <div className="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <div className="rounded-2xl bg-slate-50 p-4">
            <p className="text-xs font-medium uppercase tracking-wide text-slate-400">Monthly salary</p>
            <p className="mt-1 text-xl font-semibold text-slate-900">{inr(employee.salary)}</p>
          </div>
          <div className="rounded-2xl bg-slate-50 p-4">
            <p className="text-xs font-medium uppercase tracking-wide text-slate-400">Total balance</p>
            <p className="mt-1 text-xl font-semibold text-slate-900">{inr(employee.balance)}</p>
          </div>
          <div className="rounded-2xl bg-slate-50 p-4">
            <p className="text-xs font-medium uppercase tracking-wide text-slate-400">Loan on file</p>
            <p className="mt-1 text-xl font-semibold text-slate-900">{inr(employee.loan)}</p>
          </div>
          <div className="rounded-2xl bg-slate-50 p-4">
            <p className="text-xs font-medium uppercase tracking-wide text-slate-400">Advance outstanding</p>
            <p className="mt-1 text-xl font-semibold text-slate-900">{inr(advanceOutstanding)}</p>
            <p className="mt-0.5 text-xs text-slate-400">{inr(summary.advances.monthlyInstallment)}/month</p>
          </div>
        </div>

        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          <div className="rounded-2xl bg-slate-50 p-4">
            <h2 className="mb-3 text-sm font-semibold text-slate-900">Employment</h2>
            <div className="grid gap-3 sm:grid-cols-2">
              <Detail label="Joining date" value={prettyDate(employee.joiningDate)} />
              <Detail label="Reporting manager" value={detail.manager?.name || (employee.role === 'manager' ? 'Manages a team' : 'Admin managed')} />
              <Detail label="Branch" value={employee.branch} />
              <Detail label="Department" value={employee.department} />
              <Detail label="Pay mode" value={employee.salaryTemplate} />
              <Detail label="Biometric device" value={employee.biometricDevice} />
              <Detail label="Emergency contact" value={employee.emergencyContactName ? `${employee.emergencyContactName} · ${employee.emergencyContactPhone || '—'}` : '—'} />
              <Detail label="Address" value={employee.address} />
            </div>
          </div>
          <div className="rounded-2xl bg-slate-50 p-4">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900">Personal & bank details</h2>
              <button type="button" className="text-xs font-semibold text-teal-700" onClick={() => setReveal(!reveal)}>
                {reveal ? 'Mask' : 'Reveal'}
              </button>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <Detail label="Bank" value={employee.bankName} />
              <Detail label="Account holder" value={employee.accountHolderName} />
              <Detail label="Account number" value={employee.accountNumber ? mask(employee.accountNumber, maskAccount) : '—'} />
              <Detail label="IFSC" value={employee.ifscCode} />
              <Detail label="UPI ID" value={employee.upiId} />
              <Detail label="PAN" value={employee.panNumber ? mask(employee.panNumber, maskPan) : '—'} />
              <Detail label="Aadhaar" value={employee.aadhaarNumber ? mask(employee.aadhaarNumber, maskAadhaar) : '—'} />
              <Detail label="Alt phone" value={employee.altPhone} />
            </div>
          </div>
        </div>
      </section>

      <PageHeader eyebrow="Quick actions" title="Manage this employee" subtitle="Everything for this person in one place." />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {actions.map(([kind, title, hint, Icon]) => (
          <button
            key={kind}
            type="button"
            onClick={() => openPanel(kind)}
            className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-sm transition hover:border-teal-300 hover:shadow-md"
          >
            <span className="flex items-center gap-3">
              <span className="grid h-10 w-10 place-items-center rounded-xl bg-teal-50 text-teal-700">
                <Icon size={18} />
              </span>
              <span>
                <span className="block text-sm font-semibold text-slate-900">{title}</span>
                <span className="block text-xs text-slate-400">{hint}</span>
              </span>
            </span>
            <ChevronRight size={16} className="text-slate-300" />
          </button>
        ))}
      </div>

      {panel && (
        <Modal title={PANEL_TITLES[panel]} onClose={() => setPanel(null)} wide={panel !== 'slip'}>
          <Alert>{panelError}</Alert>
          {panel === 'attendance' && (
            <div className="space-y-4">
              <form onSubmit={saveAttendance} className="rounded-2xl border border-slate-100 bg-slate-50 p-4">
                <p className={labelClass}>Correct a day</p>
                <div className="grid gap-3 sm:grid-cols-3">
                  <input type="date" className={inputClass} required value={attForm.date} onChange={(event) => setAttForm({ ...attForm, date: event.target.value })} />
                  <select className={inputClass} value={attForm.status} onChange={(event) => setAttForm({ ...attForm, status: event.target.value })}>
                    {['Present', 'Absent', 'Half Day', 'Late Commers', 'On Leave'].map((status) => <option key={status}>{status}</option>)}
                  </select>
                  <input className={inputClass} placeholder="Punch in (09:00 AM)" value={attForm.punchInTime} onChange={(event) => setAttForm({ ...attForm, punchInTime: event.target.value })} />
                  <input className={inputClass} placeholder="Punch out (06:00 PM)" value={attForm.punchOutTime} onChange={(event) => setAttForm({ ...attForm, punchOutTime: event.target.value })} />
                  <input className={inputClass} placeholder="Total hours (09h 00m)" value={attForm.totalHours} onChange={(event) => setAttForm({ ...attForm, totalHours: event.target.value })} />
                  <input className={inputClass} placeholder="Break (00h 30m)" value={attForm.breakHours} onChange={(event) => setAttForm({ ...attForm, breakHours: event.target.value })} />
                </div>
                <button className={`${btnPrimary} mt-3`} type="submit" disabled={panelBusy === 'attendance'}>
                  {panelBusy === 'attendance' ? 'Saving…' : 'Save attendance'}
                </button>
              </form>
              {!panelData ? (
                <Spinner />
              ) : (
                <div className="space-y-2">
                  {panelData.logs.map((log) => (
                    <div key={log._id} className="rounded-xl border border-slate-100 p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="font-medium">{prettyDate(log.date)}</p>
                        <Badge value={log.status} />
                      </div>
                      <p className="mt-1 text-sm text-slate-500">
                        {log.punchInTime || '—'} → {log.punchOutTime || '—'} · {log.totalHours || '—'} · break {log.breakHours || '—'}
                      </p>
                      {log.remarks?.length > 0 && (
                        <ul className="mt-1 space-y-1 text-xs text-slate-500">
                          {log.remarks.map((item) => <li key={item._id}>“{item.text}” — {item.authorName}</li>)}
                        </ul>
                      )}
                    </div>
                  ))}
                  {panelData.logs.length === 0 && <p className="text-sm text-slate-400">No attendance logs yet.</p>}
                </div>
              )}
            </div>
          )}

          {panel === 'daily' && (
            !panelData ? <Spinner /> : (
              <div className="space-y-3">
                {panelData.dailyWorks.map((item) => (
                  <div key={item._id} className="rounded-xl border border-slate-100 p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-medium">{prettyDate(item.date)} · {item.hoursSpent}h</p>
                      <Badge value={item.status === 'reviewed' ? 'Reviewed' : 'Submitted'} />
                    </div>
                    <p className="mt-1 text-sm text-slate-700">{item.summary}</p>
                    {item.tasksWorkedOn && <p className="mt-1 text-xs text-slate-500">Tasks: {item.tasksWorkedOn}</p>}
                    {item.blockers && <p className="mt-1 text-xs text-amber-700">Blockers: {item.blockers}</p>}
                    {item.nextPlan && <p className="mt-1 text-xs text-slate-500">Next: {item.nextPlan}</p>}
                    {(item.managerRemark || item.adminRemark) && (
                      <p className="mt-1 text-xs text-emerald-700">Remark: {item.managerRemark || item.adminRemark}</p>
                    )}
                  </div>
                ))}
                {panelData.dailyWorks.length === 0 && <p className="text-sm text-slate-400">No daily work logs yet.</p>}
              </div>
            )
          )}

          {panel === 'tasks' && (
            !panelData ? <Spinner /> : (
              <div className="space-y-3">
                {panelData.tasks.map((task) => (
                  <div key={task._id} className="rounded-xl border border-slate-100 p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-medium">{task.title}</p>
                      <div className="flex gap-2"><Badge value={task.priority} /><Badge value={task.status} /></div>
                    </div>
                    {task.detail && <p className="mt-1 text-sm text-slate-500">{task.detail}</p>}
                    <p className="mt-1 text-xs text-slate-400">
                      Assigned: {prettyDate(task.createdAt)} · Due: {prettyDate(task.dueDate)}
                      {task.targetDate ? ` · Extended target: ${prettyDate(task.targetDate)}` : ''} · by {assignerOf(task)}
                    </p>
                    {task.pendingReason && (
                      <p className="mt-1 rounded-lg bg-amber-50 px-2 py-1 text-xs text-amber-800">Employee remark: {task.pendingReason}</p>
                    )}
                  </div>
                ))}
                {panelData.tasks.length === 0 && <p className="text-sm text-slate-400">No tasks assigned yet.</p>}
              </div>
            )
          )}

          {panel === 'leaves' && (
            <div className="space-y-4">
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                {summary.leaves.map((balance) => (
                  <div key={balance.type} className="rounded-xl bg-slate-50 p-3">
                    <p className="text-xs text-slate-500">{balance.type}</p>
                    <p className="text-lg font-semibold text-slate-900">{balance.remaining}<span className="text-xs font-normal text-slate-400"> / {balance.entitled} left</span></p>
                  </div>
                ))}
              </div>
              {!panelData ? <Spinner /> : (
                <div className="space-y-3">
                  {panelData.leaves.map((leave) => (
                    <div key={leave._id} className="rounded-xl border border-slate-100 p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="font-medium">{leave.leaveType} · {prettyDate(leave.startDate)} → {prettyDate(leave.endDate)}</p>
                        <Badge value={leave.status} />
                      </div>
                      <p className="mt-1 text-sm text-slate-600">{leave.reason}</p>
                      {leave.remark && <p className="mt-1 text-xs text-slate-500">Remark: {leave.remark} {leave.remarkBy && `— ${leave.remarkBy}`}</p>}
                      {leave.status === 'Pending' && (
                        <div className="mt-2 flex gap-2">
                          <button type="button" className={btnGhost} disabled={panelBusy === leave._id} onClick={() => decide('leaves', leave._id, 'Approved')}>Approve</button>
                          <button type="button" className={btnDanger} disabled={panelBusy === leave._id} onClick={() => decide('leaves', leave._id, 'Rejected')}>Reject</button>
                        </div>
                      )}
                    </div>
                  ))}
                  {panelData.leaves.length === 0 && <p className="text-sm text-slate-400">No leave requests yet.</p>}
                </div>
              )}
            </div>
          )}

          {panel === 'advances' && (
            !panelData ? <Spinner /> : (
              <div className="space-y-3">
                <div className="grid gap-2 sm:grid-cols-3">
                  <div className="rounded-xl bg-slate-50 p-3"><p className="text-xs text-slate-500">Approved total</p><p className="font-semibold">{inr(panelData.summary.approvedTotal)}</p></div>
                  <div className="rounded-xl bg-slate-50 p-3"><p className="text-xs text-slate-500">Pending total</p><p className="font-semibold">{inr(panelData.summary.pendingTotal)}</p></div>
                  <div className="rounded-xl bg-slate-50 p-3"><p className="text-xs text-slate-500">Monthly installment</p><p className="font-semibold">{inr(panelData.summary.monthlyInstallment)}</p></div>
                </div>
                {panelData.advances.map((advance) => (
                  <div key={advance._id} className="rounded-xl border border-slate-100 p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-medium">{inr(advance.amount)} · {advance.installments} installment(s)</p>
                      <Badge value={advance.status} />
                    </div>
                    <p className="mt-1 text-sm text-slate-600">{advance.reason}</p>
                    <p className="mt-1 text-xs text-slate-400">
                      Required {prettyDate(advance.requiredDate)} · {inr(advance.installmentAmount)}/month
                      {advance.reviewedByName && ` · Reviewed by ${advance.reviewedByName} (${advance.reviewedByRole || 'Admin'})`}
                    </p>
                    {advance.remark && <p className="mt-1 text-xs text-slate-500">Remark: {advance.remark}</p>}
                    {advance.status === 'Pending' && (
                      <div className="mt-2 flex gap-2">
                        <button type="button" className={btnGhost} disabled={panelBusy === advance._id} onClick={() => decide('advances', advance._id, 'Approved')}>Approve</button>
                        <button type="button" className={btnDanger} disabled={panelBusy === advance._id} onClick={() => decide('advances', advance._id, 'Rejected')}>Reject</button>
                      </div>
                    )}
                  </div>
                ))}
                {panelData.advances.length === 0 && <p className="text-sm text-slate-400">No advance requests yet.</p>}
              </div>
            )
          )}

          {panel === 'expenses' && (
            !panelData ? <Spinner /> : (
              <div className="space-y-3">
                {panelData.expenses.map((expense) => (
                  <div key={expense._id} className="rounded-xl border border-slate-100 p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-medium">{inr(expense.amount)} · {expense.category}</p>
                      <Badge value={expense.status} />
                    </div>
                    <p className="mt-1 text-sm text-slate-600">{expense.description}</p>
                    <p className="mt-1 text-xs text-slate-500">
                      {expense.projectName ? `${expense.projectName}${expense.projectCode ? ` (${expense.projectCode})` : ''}` : 'Project not recorded'}
                      {expense.projectDetails ? ` · ${expense.projectDetails}` : ''}
                    </p>
                    <p className="mt-1 text-xs text-slate-400">
                      Bill date {prettyDate(expense.expenseDate)}
                      {expense.receiptFileUrl && (
                        <> · <a className="font-semibold text-teal-700" href={expense.receiptFileUrl} target="_blank" rel="noreferrer">Receipt</a></>
                      )}
                    </p>
                    {expense.remark && <p className="mt-1 text-xs text-slate-500">Remark: {expense.remark} {expense.remarkBy && `— ${expense.remarkBy}`}</p>}
                    {expense.status === 'Pending' && (
                      <div className="mt-2 flex gap-2">
                        <button type="button" className={btnGhost} disabled={panelBusy === expense._id} onClick={() => decide('expenses', expense._id, 'Approved')}>Approve</button>
                        <button type="button" className={btnDanger} disabled={panelBusy === expense._id} onClick={() => decide('expenses', expense._id, 'Rejected')}>Reject</button>
                      </div>
                    )}
                  </div>
                ))}
                {panelData.expenses.length === 0 && <p className="text-sm text-slate-400">No expense claims yet.</p>}
              </div>
            )
          )}

          {panel === 'payroll' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-end gap-3">
                <Field label="Month">
                  <input
                    type="month"
                    className={inputClass}
                    value={month}
                    onChange={(event) => {
                      setMonth(event.target.value);
                      setPanelData(null);
                      api(`/payroll?month=${encodeURIComponent(event.target.value)}&employeeId=${id}`)
                        .then(setPanelData)
                        .catch((err) => {
                          setPanelError(err.message);
                          setPanelData({ month: event.target.value, rows: [] });
                        });
                    }}
                  />
                </Field>
                <p className="pb-2 text-xs text-slate-400">{prettyMonth(month)}</p>
              </div>
              {!panelData ? <Spinner /> : !panelData.rows[0] ? (
                <p className="text-sm text-slate-400">No payroll row for this month.</p>
              ) : (
                (() => {
                  const row = panelData.rows[0];
                  return (
                    <div className="space-y-4">
                      <div className="grid gap-2 sm:grid-cols-3">
                        <div className="rounded-xl bg-slate-50 p-3"><p className="text-xs text-slate-500">Net payable</p><p className="font-semibold">{inr(row.netPay)}</p></div>
                        <div className="rounded-xl bg-slate-50 p-3"><p className="text-xs text-slate-500">Monthly salary</p><p className="font-semibold">{inr(row.employee.salary)}</p></div>
                        <div className="rounded-xl bg-slate-50 p-3"><p className="text-xs text-slate-500">Status</p><div className="mt-1"><Badge value={row.paymentStatus} /></div></div>
                      </div>
                      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-100 p-3">
                        <select className={inputClass} value={row.paymentStatus} disabled={!row.payrollId} onChange={(event) => changePayrollStatus(row, event.target.value)}>
                          {['Pending', 'Processing', 'Paid'].map((status) => <option key={status}>{status}</option>)}
                        </select>
                        {row.receiptUrl ? (
                          <a className="text-sm font-semibold text-teal-700" href={row.receiptUrl} target="_blank" rel="noreferrer">Open receipt · {prettyDate(row.uploadedAt)}</a>
                        ) : (
                          <span className="text-xs text-slate-400">No receipt uploaded</span>
                        )}
                      </div>
                      <form onSubmit={uploadReceipt} className="space-y-3 rounded-xl border border-slate-100 p-3">
                        <Field label="Upload salary receipt (image or PDF, up to 5MB)">
                          <input type="file" accept="image/*,application/pdf" className={inputClass} onChange={(event) => setPayFile(event.target.files?.[0] || null)} />
                        </Field>
                        <button className={btnPrimary} type="submit" disabled={panelBusy === 'receipt'}>
                          <Upload size={14} /> {panelBusy === 'receipt' ? 'Uploading…' : 'Upload receipt'}
                        </button>
                      </form>
                    </div>
                  );
                })()
              )}
            </div>
          )}

          {panel === 'slip' && (
            <div className="space-y-4">
              <p className="text-sm text-slate-500">
                Preview the monthly salary slip for the selected month, then print it or download a clean PDF.
              </p>
              <div className="flex flex-wrap items-end gap-3">
                <Field label="Month">
                  <input type="month" className={inputClass} value={slipMonth} onChange={(event) => setSlipMonth(event.target.value)} />
                </Field>
                <button type="button" className={btnPrimary} disabled={slipBusy} onClick={() => generateReport(slipMonth)}>
                  <FileText size={16} /> {slipBusy ? 'Preparing…' : 'Open salary slip preview'}
                </button>
              </div>
            </div>
          )}

          {panel === 'edit' && form && (
            <form onSubmit={saveEdit} className="grid gap-4 sm:grid-cols-2">
              <Field label="Name"><input className={inputClass} required value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} /></Field>
              <Field label="Employee code"><input className={inputClass} required value={form.employeeCode} onChange={(event) => setForm({ ...form, employeeCode: event.target.value })} /></Field>
              <Field label="Email"><input className={inputClass} type="email" required value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} /></Field>
              <Field label="Designation">
                <select className={inputClass} value={form.designation} onChange={(event) => setForm({ ...form, designation: event.target.value })}>
                  <option value="">Select…</option>
                  {[
                    ...DESIGNATIONS,
                    ...(form.designation && !DESIGNATIONS.includes(form.designation) ? [form.designation] : []),
                  ].map((item) => (
                    <option key={item} value={item}>{item}</option>
                  ))}
                </select>
              </Field>
              <Field label="Department"><input className={inputClass} value={form.department} onChange={(event) => setForm({ ...form, department: event.target.value })} /></Field>
              <Field label="Branch"><input className={inputClass} value={form.branch} onChange={(event) => setForm({ ...form, branch: event.target.value })} /></Field>
              <Field label="Salary template"><input className={inputClass} value={form.salaryTemplate} onChange={(event) => setForm({ ...form, salaryTemplate: event.target.value })} /></Field>
              <Field label="Biometric device"><input className={inputClass} value={form.biometricDevice} onChange={(event) => setForm({ ...form, biometricDevice: event.target.value })} /></Field>
              <Field label="Joining date"><input type="date" className={inputClass} value={form.joiningDate} onChange={(event) => setForm({ ...form, joiningDate: event.target.value })} /></Field>
              {employee.role === 'employee' && (
                <Field label="Reporting manager">
                  <select className={inputClass} value={form.managerId} onChange={(event) => setForm({ ...form, managerId: event.target.value })}>
                    <option value="">Unassigned (admin managed)</option>
                    {managers.map((manager) => (
                      <option key={manager._id} value={manager._id}>
                        {manager.name} · {manager.designation} ({manager.employeeCode || manager.employeeId})
                      </option>
                    ))}
                  </select>
                </Field>
              )}
              <Field label="Status">
                <select className={inputClass} value={form.status} onChange={(event) => setForm({ ...form, status: event.target.value })}>
                  {['Active', 'Pending', 'Inactive'].map((status) => <option key={status}>{status}</option>)}
                </select>
              </Field>
              <Field label="Phone"><input className={inputClass} value={form.phone} onChange={(event) => setForm({ ...form, phone: event.target.value })} /></Field>
              <Field label="Alternate phone"><input className={inputClass} value={form.altPhone} onChange={(event) => setForm({ ...form, altPhone: event.target.value })} /></Field>
              <Field label="Emergency contact name"><input className={inputClass} value={form.emergencyContactName} onChange={(event) => setForm({ ...form, emergencyContactName: event.target.value })} /></Field>
              <Field label="Emergency contact phone"><input className={inputClass} value={form.emergencyContactPhone} onChange={(event) => setForm({ ...form, emergencyContactPhone: event.target.value })} /></Field>
              <Field label="Address"><input className={inputClass} value={form.address} onChange={(event) => setForm({ ...form, address: event.target.value })} /></Field>
              <Field label="Bank name"><input className={inputClass} value={form.bankName} onChange={(event) => setForm({ ...form, bankName: event.target.value })} /></Field>
              <Field label="Account holder"><input className={inputClass} value={form.accountHolderName} onChange={(event) => setForm({ ...form, accountHolderName: event.target.value })} /></Field>
              <Field label="Account number"><input className={inputClass} value={form.accountNumber} onChange={(event) => setForm({ ...form, accountNumber: event.target.value })} /></Field>
              <Field label="IFSC code"><input className={inputClass} value={form.ifscCode} onChange={(event) => setForm({ ...form, ifscCode: event.target.value })} /></Field>
              <Field label="UPI ID"><input className={inputClass} value={form.upiId} onChange={(event) => setForm({ ...form, upiId: event.target.value })} /></Field>
              <Field label="PAN number"><input className={inputClass} value={form.panNumber} onChange={(event) => setForm({ ...form, panNumber: event.target.value })} /></Field>
              <Field label="Aadhaar number"><input className={inputClass} value={form.aadhaarNumber} onChange={(event) => setForm({ ...form, aadhaarNumber: event.target.value })} /></Field>
              <Field label="Monthly salary"><input type="number" min="0" className={inputClass} value={form.salary} onChange={(event) => setForm({ ...form, salary: event.target.value })} /></Field>
              <Field label="Old balance"><input type="number" className={inputClass} value={form.oldBalance} onChange={(event) => setForm({ ...form, oldBalance: event.target.value })} /></Field>
              <Field label="Loan"><input type="number" min="0" className={inputClass} value={form.loan} onChange={(event) => setForm({ ...form, loan: event.target.value })} /></Field>
              <Field label="Deduction"><input type="number" min="0" className={inputClass} value={form.deduction} onChange={(event) => setForm({ ...form, deduction: event.target.value })} /></Field>
              <Field label="Reset password"><input className={inputClass} value={form.password} placeholder="Leave blank to keep" onChange={(event) => setForm({ ...form, password: event.target.value })} /></Field>
              <div className="flex justify-end gap-2 sm:col-span-2">
                <button type="button" className={btnGhost} onClick={() => setPanel(null)}>Cancel</button>
                <button className={btnPrimary} type="submit" disabled={panelBusy === 'save'}>
                  {panelBusy === 'save' ? 'Saving…' : 'Save employee'}
                </button>
              </div>
            </form>
          )}
        </Modal>
      )}

      {slipPreview && <SalarySlipModal preview={slipPreview} onClose={() => setSlipPreview(null)} />}
    </div>
  );
}
