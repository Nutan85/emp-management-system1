import { useEffect, useState } from 'react';
import { api } from '../../api';
import { Alert, Badge, Field, PageHeader, Spinner, btnPrimary, inputClass } from '../../components/ui';
import { inr, prettyDate, todayInput } from '../../lib/format';

const CATEGORIES = ['Travel', 'Food', 'Supplies', 'Loan', 'Other'];

function ageDays(value) {
  if (!value) return 0;
  const [year, month, day] = value.split('-').map(Number);
  const target = new Date(year, month - 1, day);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.round((today - target) / 86400000);
}

export default function EmployeeExpenses() {
  const [expenses, setExpenses] = useState(null);
  const [projects, setProjects] = useState([]);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [file, setFile] = useState(null);
  const [customProject, setCustomProject] = useState(false);
  const [form, setForm] = useState({
    projectName: '',
    projectCode: '',
    projectDetails: '',
    category: 'Travel',
    amount: '',
    description: '',
    expenseDate: todayInput(),
    approvalCode: '',
  });

  async function load() {
    setExpenses((await api('/expenses')).expenses);
  }

  useEffect(() => {
    Promise.all([api('/expenses'), api('/expenses/projects')])
      .then(([expenseData, projectData]) => {
        setExpenses(expenseData.expenses);
        setProjects(projectData.projects || []);
      })
      .catch((err) => setError(err.message));
  }, []);

  function chooseProject(value) {
    if (value === '__custom__') {
      setCustomProject(true);
      setForm((current) => ({ ...current, projectName: '', projectCode: '', projectDetails: '' }));
      return;
    }
    setCustomProject(false);
    const project = projects.find((item) => item.name === value);
    setForm((current) => ({
      ...current,
      projectName: value,
      projectCode: project?.code || '',
      projectDetails: project?.details || current.projectDetails,
    }));
  }

  const age = ageDays(form.expenseDate);
  const needsApproval = age > 2;
  const future = age < 0;

  async function submit(event) {
    event.preventDefault();
    setError('');
    setMessage('');
    if (future) {
      setError('Bill date cannot be in the future.');
      return;
    }
    if (!form.projectName.trim()) {
      setError('Choose or enter the project this expense belongs to.');
      return;
    }
    if (!file) {
      setError('Attach a receipt image or PDF.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError('Receipt must be 5MB or smaller.');
      return;
    }
    const allowed = file.type.startsWith('image/') || file.type === 'application/pdf';
    if (!allowed) {
      setError('Receipt must be an image or a PDF.');
      return;
    }
    if (needsApproval && !form.approvalCode.trim()) {
      setError('This bill is more than 2 days old. Enter the admin special approval code to continue.');
      return;
    }
    const body = new FormData();
    body.append('projectName', form.projectName.trim());
    body.append('projectCode', form.projectCode.trim());
    body.append('projectDetails', form.projectDetails.trim());
    body.append('category', form.category);
    body.append('amount', form.amount);
    body.append('description', form.description);
    body.append('expenseDate', form.expenseDate);
    if (needsApproval) body.append('approvalCode', form.approvalCode.trim());
    body.append('receipt', file);
    try {
      await api('/expenses', { method: 'POST', formData: body });
      setMessage('Expense claim submitted.');
      setForm({
        projectName: '',
        projectCode: '',
        projectDetails: '',
        category: 'Travel',
        amount: '',
        description: '',
        expenseDate: todayInput(),
        approvalCode: '',
      });
      setCustomProject(false);
      setFile(null);
      load();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div>
      <PageHeader
        eyebrow="Bills"
        title="Expenses"
        subtitle="Submit travel, food, supplies, or loan claims for today or the previous 2 days. Older bills need an admin special approval code. Images and PDFs up to 5MB."
      />
      <div className="grid gap-4 lg:grid-cols-[380px_1fr]">
        <form onSubmit={submit} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <Alert>{error}</Alert>
          <Alert tone="ok">{message}</Alert>
          {needsApproval && (
            <Alert tone="warn">
              This bill date is more than 2 days ago. Submission stays blocked until you enter an admin permission / special approval code.
            </Alert>
          )}
          <Field label="Bill date">
            <input
              className={inputClass}
              type="date"
              required
              max={todayInput()}
              value={form.expenseDate}
              onChange={(event) => setForm({ ...form, expenseDate: event.target.value })}
            />
          </Field>
          <Field label="Project">
            <select
              className={inputClass}
              required={!customProject}
              value={customProject ? '__custom__' : form.projectName}
              onChange={(event) => chooseProject(event.target.value)}
            >
              <option value="">Select project</option>
              {projects.map((project) => (
                <option key={project.code || project.name} value={project.name}>
                  {project.name}{project.code ? ` · ${project.code}` : ''}
                </option>
              ))}
              <option value="__custom__">Other / type a project name</option>
            </select>
          </Field>
          {customProject && (
            <Field label="Project name">
              <input
                className={inputClass}
                required
                value={form.projectName}
                onChange={(event) => setForm({ ...form, projectName: event.target.value })}
                placeholder="Type the project or site name"
              />
            </Field>
          )}
          <Field label="Project details (optional)">
            <input
              className={inputClass}
              value={form.projectDetails}
              onChange={(event) => setForm({ ...form, projectDetails: event.target.value })}
              placeholder="Site, work order or cost centre notes"
            />
          </Field>
          <Field label="Category">
            <select className={inputClass} value={form.category} onChange={(event) => setForm({ ...form, category: event.target.value })}>
              {CATEGORIES.map((category) => <option key={category}>{category}</option>)}
            </select>
          </Field>
          <Field label="Amount (INR)">
            <input className={inputClass} type="number" min="1" step="0.01" required value={form.amount} onChange={(event) => setForm({ ...form, amount: event.target.value })} />
          </Field>
          <Field label="Description">
            <textarea className={inputClass} rows={4} required value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} />
          </Field>
          <Field label="Receipt (image or PDF, max 5MB)">
            <input
              className={inputClass}
              type="file"
              accept="image/*,.pdf,application/pdf"
              onChange={(event) => setFile(event.target.files?.[0] || null)}
            />
          </Field>
          {needsApproval && (
            <Field label="Admin permission / special approval code">
              <input
                className={inputClass}
                required
                value={form.approvalCode}
                onChange={(event) => setForm({ ...form, approvalCode: event.target.value })}
                placeholder="Code issued by admin"
                autoComplete="off"
              />
            </Field>
          )}
          <button className={btnPrimary} type="submit">Submit claim</button>
        </form>
        {!expenses ? (
          <Spinner />
        ) : (
          <div className="space-y-3">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-400">Claim history</h2>
            {expenses.map((expense) => (
              <article key={expense._id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="flex items-center justify-between gap-3">
                  <h2 className="font-semibold">{expense.category} · {inr(expense.amount)}</h2>
                  <Badge value={expense.status} />
                </div>
                <p className="mt-1 text-xs font-semibold text-teal-700">
                  {expense.projectName || 'Project not recorded'}
                  {expense.projectCode ? ` · ${expense.projectCode}` : ''}
                </p>
                {expense.projectDetails && <p className="text-xs text-slate-500">{expense.projectDetails}</p>}
                <p className="mt-2 text-sm text-slate-600">{expense.description}</p>
                <p className="mt-2 text-xs text-slate-400">
                  Bill date {prettyDate(expense.expenseDate || expense.createdAt)}
                  {expense.specialApproval ? ' · Filed with special approval' : ''}
                </p>
                {expense.remark && (
                  <div className={`mt-3 rounded-xl px-3 py-2 text-sm ${expense.status === 'Rejected' ? 'bg-rose-50 text-rose-700' : 'bg-slate-50 text-slate-600'}`}>
                    <span className="font-semibold">Admin remark: </span>
                    {expense.remark}
                    {expense.remarkBy ? <span className="text-xs text-slate-400"> — {expense.remarkBy}</span> : null}
                  </div>
                )}
                {expense.receiptFileUrl && (
                  <a className="mt-2 inline-block text-sm font-semibold text-teal-700" href={expense.receiptFileUrl} target="_blank" rel="noreferrer">
                    View receipt
                  </a>
                )}
              </article>
            ))}
            {expenses.length === 0 && <p className="text-sm text-slate-400">No claims yet.</p>}
          </div>
        )}
      </div>
    </div>
  );
}
