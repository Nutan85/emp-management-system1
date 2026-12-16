import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Download, FileText, Upload } from 'lucide-react';
import { api } from '../../api';
import { Alert, Badge, Field, Modal, PageHeader, Spinner, btnDanger, btnGhost, btnPrimary, inputClass } from '../../components/ui';
import { MASTER_LINKS, currentMonthInput, inr, prettyDate, prettyMonth } from '../../lib/format';

const EMPTY = { name: '', code: '', category: '', description: '', effectiveDate: '', isActive: true };
const RULE_CATEGORIES = ['Attendance', 'Leave', 'Payroll', 'General'];

export default function MasterPage({ type: typeProp }) {
  const params = useParams();
  const type = typeProp || params.type;
  const title = MASTER_LINKS.find(([key]) => key === type)?.[1] || 'Master';
  const [records, setRecords] = useState(null);
  const [form, setForm] = useState(EMPTY);
  const [editing, setEditing] = useState(null);
  const [error, setError] = useState('');
  const [payrollMonth, setPayrollMonth] = useState(currentMonthInput());
  const [payrollRows, setPayrollRows] = useState(null);
  const [payrollError, setPayrollError] = useState('');
  const [upload, setUpload] = useState(null);
  const [busy, setBusy] = useState(false);

  async function load() {
    try {
      setRecords((await api(`/masters/${type}`)).records);
      setError('');
    } catch (err) {
      setError(err.message);
    }
  }

  async function loadPayroll(month = payrollMonth) {
    try {
      const data = await api(`/payroll?month=${month}`);
      setPayrollRows(data.rows);
      setPayrollError('');
    } catch (err) {
      setPayrollError(err.message);
      setPayrollRows([]);
    }
  }

  useEffect(() => {
    setForm(EMPTY);
    setEditing(null);
    setRecords(null);
    load();
  }, [type]);

  useEffect(() => {
    if (type !== 'salary-template') {
      setPayrollRows(null);
      return;
    }
    setPayrollRows(null);
    loadPayroll(payrollMonth);
  }, [type, payrollMonth]);

  async function save(event) {
    event.preventDefault();
    try {
      if (editing) {
        await api(`/masters/${editing}`, { method: 'PUT', body: form });
      } else {
        await api(`/masters/${type}`, { method: 'POST', body: form });
      }
      setForm(EMPTY);
      setEditing(null);
      load();
    } catch (err) {
      setError(err.message);
    }
  }

  async function remove(id) {
    if (!window.confirm('Delete this record?')) return;
    await api(`/masters/${id}`, { method: 'DELETE' });
    load();
  }

  function openUpload(row) {
    setUpload({ row, file: null });
    setPayrollError('');
  }

  async function submitUpload(event) {
    event.preventDefault();
    if (!upload?.file) {
      setPayrollError('Choose a salary receipt image or PDF.');
      return;
    }
    if (upload.file.size > 5 * 1024 * 1024) {
      setPayrollError('Receipt must be 5MB or smaller.');
      return;
    }
    const allowed = upload.file.type.startsWith('image/') || upload.file.type === 'application/pdf';
    if (!allowed) {
      setPayrollError('Receipt must be an image or a PDF.');
      return;
    }
    setBusy(true);
    setPayrollError('');
    try {
      const body = new FormData();
      body.append('month', payrollMonth);
      body.append('receipt', upload.file);
      await api(`/payroll/${upload.row.employee._id}/receipt`, { method: 'POST', formData: body });
      setUpload(null);
      await loadPayroll();
    } catch (err) {
      setPayrollError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function markPaid(row) {
    if (!row.payrollId) return;
    try {
      await api(`/payroll/${row.payrollId}/status`, { method: 'PATCH', body: { status: 'Paid' } });
      await loadPayroll();
    } catch (err) {
      setPayrollError(err.message);
    }
  }

  return (
    <div>
      <PageHeader
        eyebrow="Manage"
        title={title}
        subtitle={type === 'settings' ? 'Company settings for KP Industries, operated by KP Technologies.' : `Maintain ${title.toLowerCase()} records used across attendance, payroll, and reports.`}
      />
      <Alert>{error}</Alert>

      {type === 'salary-template' && (
        <section className="mt-4 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-col gap-3 border-b border-slate-100 px-5 py-4 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <h2 className="font-semibold">Employee salary & receipts</h2>
              <p className="mt-1 text-sm text-slate-500">
                Attendance-linked salary details with the receipt uploaded for each employee.
              </p>
            </div>
            <label className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm shadow-sm">
              <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">Month</span>
              <input
                className="bg-transparent text-sm font-medium text-slate-800 outline-none"
                type="month"
                value={payrollMonth}
                max={currentMonthInput()}
                onChange={(event) => setPayrollMonth(event.target.value)}
              />
            </label>
          </div>
          <div className="px-5 pt-4">
            <Alert>{payrollError}</Alert>
          </div>
          {!payrollRows ? (
            <Spinner />
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                  <tr>
                    {['Employee', 'Basic salary', 'HRA / allowances', 'Attendance deduction', 'Advance deduction', 'Other deduction', 'Net salary', 'Payment', 'Receipt', 'Actions'].map((heading) => (
                      <th key={heading} className="px-4 py-3 font-semibold">{heading}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {payrollRows.map((row) => (
                    <tr key={row.employee._id} className="border-t border-slate-100 align-top">
                      <td className="px-4 py-3">
                        <p className="font-medium">{row.employee.name}</p>
                        <p className="text-xs text-slate-400">{row.employee.employeeId} · {row.employee.designation}</p>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">{inr(row.basicPay)}</td>
                      <td className="px-4 py-3 whitespace-nowrap">{inr(row.hra + row.allowances)}</td>
                      <td className="px-4 py-3 whitespace-nowrap text-rose-700">{inr(row.attendanceDeduction)}</td>
                      <td className="px-4 py-3 whitespace-nowrap text-rose-700">{inr(row.advanceDeduction)}</td>
                      <td className="px-4 py-3 whitespace-nowrap text-rose-700">{inr(row.otherDeduction)}</td>
                      <td className="px-4 py-3 whitespace-nowrap font-semibold">{inr(row.netPay)}</td>
                      <td className="px-4 py-3"><Badge value={row.paymentStatus} /></td>
                      <td className="px-4 py-3">
                        <Badge value={row.receiptUrl ? 'Uploaded' : 'Not uploaded'} />
                        {row.receiptUrl && (
                          <div className="mt-2 flex items-center gap-3 whitespace-nowrap text-xs">
                            <a className="inline-flex items-center gap-1 font-semibold text-teal-700" href={row.receiptUrl} target="_blank" rel="noreferrer">
                              <FileText size={13} /> View
                            </a>
                            <a className="inline-flex items-center gap-1 font-semibold text-slate-600" href={row.receiptUrl} download={row.receiptName || ''}>
                              <Download size={13} /> Download
                            </a>
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap gap-2">
                          <button type="button" className={btnGhost} onClick={() => openUpload(row)}>
                            <Upload size={14} /> {row.receiptUrl ? 'Replace' : 'Upload'}
                          </button>
                          {row.payrollId && row.paymentStatus !== 'Paid' && (
                            <button type="button" className={btnGhost} onClick={() => markPaid(row)}>Mark paid</button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {payrollRows.length === 0 && <p className="px-5 py-8 text-sm text-slate-400">No employees found.</p>}
            </div>
          )}
          <p className="border-t border-slate-100 px-5 py-3 text-xs text-slate-400">
            Salary for {prettyMonth(payrollMonth)} · attendance deductions use absences, half days and late-mark penalties (every 2 late marks = 0.5 absent day) · overtime is qualified after 06:30 PM · advances use approved monthly installments.
          </p>
        </section>
      )}

      <div className="mt-4 grid gap-4 lg:grid-cols-[320px_1fr]">
        <form onSubmit={save} className="h-fit space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <Field label={type === 'rules' ? 'Rule title' : 'Name'}><input className={inputClass} required value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} /></Field>
          <Field label="Code"><input className={inputClass} value={form.code} onChange={(event) => setForm({ ...form, code: event.target.value })} /></Field>
          {type === 'rules' && (
            <>
              <Field label="Category">
                <input
                  className={inputClass}
                  list="rule-categories"
                  value={form.category}
                  placeholder="Attendance, Payroll..."
                  onChange={(event) => setForm({ ...form, category: event.target.value })}
                />
                <datalist id="rule-categories">
                  {RULE_CATEGORIES.map((item) => <option key={item} value={item} />)}
                </datalist>
              </Field>
              <Field label="Effective date">
                <input
                  className={inputClass}
                  type="date"
                  value={form.effectiveDate || ''}
                  onChange={(event) => setForm({ ...form, effectiveDate: event.target.value })}
                />
              </Field>
            </>
          )}
          <Field label="Description"><textarea className={inputClass} rows={type === 'rules' ? 4 : 3} value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} /></Field>
          {type === 'rules' && (
            <label className="flex items-center gap-2 text-sm text-slate-600">
              <input
                type="checkbox"
                checked={form.isActive !== false}
                onChange={(event) => setForm({ ...form, isActive: event.target.checked })}
              />
              Active (visible to employees and managers)
            </label>
          )}
          <div className="flex gap-2">
            <button className={btnPrimary} type="submit">{editing ? 'Update' : 'Add record'}</button>
            {editing && (
              <button type="button" className={btnGhost} onClick={() => { setEditing(null); setForm(EMPTY); }}>Cancel</button>
            )}
          </div>
        </form>
        {!records ? (
          <Spinner />
        ) : (
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            {records.map((record) => (
              <div key={record._id} className="flex flex-col gap-3 border-b border-slate-100 px-5 py-4 last:border-b-0 sm:flex-row sm:items-center">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-semibold">{record.name}</p>
                    {type === 'rules' && (
                      <>
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                          {record.category || 'General'}
                        </span>
                        <Badge value={record.isActive ? 'Active' : 'Inactive'} />
                      </>
                    )}
                  </div>
                  <p className="text-xs text-slate-400">{record.code}</p>
                  <p className="mt-1 text-sm text-slate-500">{record.description}</p>
                  {type === 'rules' && record.effectiveDate && (
                    <p className="mt-1 text-xs text-slate-400">Effective {prettyDate(record.effectiveDate)}</p>
                  )}
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    className={btnGhost}
                    onClick={() => {
                      setEditing(record._id);
                      setForm({
                        name: record.name,
                        code: record.code,
                        category: record.category || '',
                        description: record.description,
                        effectiveDate: record.effectiveDate ? String(record.effectiveDate).slice(0, 10) : '',
                        isActive: record.isActive !== false,
                      });
                    }}
                  >
                    Edit
                  </button>
                  <button type="button" className={btnDanger} onClick={() => remove(record._id)}>Delete</button>
                </div>
              </div>
            ))}
            {records.length === 0 && <p className="p-6 text-sm text-slate-400">No records yet.</p>}
          </div>
        )}
      </div>

      {upload && (
        <Modal title="Upload salary receipt" onClose={() => setUpload(null)}>
          <form onSubmit={submitUpload} className="space-y-4">
            <Alert>{payrollError}</Alert>
            <div className="rounded-xl bg-slate-50 px-4 py-3 text-sm text-slate-600">
              <p className="font-semibold text-slate-900">{upload.row.employee.name}</p>
              <p className="mt-1">{prettyMonth(payrollMonth)} · Net salary {inr(upload.row.netPay)}</p>
            </div>
            <Field label="Salary receipt (image or PDF, max 5MB)">
              <input
                className={inputClass}
                type="file"
                accept="image/*,.pdf,application/pdf"
                onChange={(event) => setUpload({ ...upload, file: event.target.files?.[0] || null })}
              />
            </Field>
            <div className="flex justify-end gap-2">
              <button type="button" className={btnGhost} onClick={() => setUpload(null)}>Cancel</button>
              <button className={btnPrimary} type="submit" disabled={busy}>
                {busy ? 'Uploading…' : 'Upload receipt'}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
