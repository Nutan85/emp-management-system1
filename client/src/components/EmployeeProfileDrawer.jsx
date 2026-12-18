import { useEffect, useMemo, useState } from 'react';
import { Banknote, CalendarDays, Camera, CreditCard, KeyRound, Mail, MapPin, Pencil, Phone, Save, ShieldCheck, Trash2, UserRound, Users, X } from 'lucide-react';
import { api } from '../api';
import { useAuth } from '../context/AuthContext';
import PasswordChangeModal from './PasswordChange';
import { Alert, Avatar, Badge, btnGhost, btnPrimary, inputClass } from './ui';
import { inr, maskAadhaar, maskAccount, maskPan, prettyDate } from '../lib/format';

const EMPTY_FORM = {
  email: '',
  phone: '',
  altPhone: '',
  address: '',
  emergencyContactName: '',
  emergencyContactPhone: '',
  bankName: '',
  accountHolderName: '',
  accountNumber: '',
  ifscCode: '',
  upiId: '',
  panNumber: '',
  aadhaarNumber: '',
};

function toForm(user) {
  return Object.fromEntries(
    Object.keys(EMPTY_FORM).map((field) => [field, user?.[field] || '']),
  );
}

export default function EmployeeProfileDrawer({ open, onClose }) {
  const { user, refresh } = useAuth();
  const [detail, setDetail] = useState(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [busy, setBusy] = useState(false);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [reveal, setReveal] = useState(false);

  useEffect(() => {
    if (!open || !user?._id) return;
    setError('');
    setMessage('');
    setEditing(false);
    setReveal(false);
    setForm(toForm(user));
    api(`/employees/${user._id}`)
      .then(setDetail)
      .catch((err) => setError(err.message));
  }, [open, user?._id]);

  const profile = detail?.employee || user || {};
  const summary = detail?.summary;
  const manager = detail?.manager;
  const managerName = manager?.name || '—';

  const personalRows = useMemo(
    () => [
      ['Email', profile.email || '—', Mail],
      ['Phone', profile.phone || '—', Phone],
      ['Alternative phone', profile.altPhone || '—', Phone],
      ['Address', profile.address || '—', MapPin],
      [
        'Emergency contact',
        profile.emergencyContactName
          ? `${profile.emergencyContactName}${profile.emergencyContactPhone ? ` · ${profile.emergencyContactPhone}` : ''}`
          : '—',
        UserRound,
      ],
      ['PAN', profile.panNumber ? (reveal ? profile.panNumber : maskPan(profile.panNumber)) : '—', ShieldCheck],
      [
        'Aadhaar',
        profile.aadhaarNumber ? (reveal ? profile.aadhaarNumber : maskAadhaar(profile.aadhaarNumber)) : '—',
        ShieldCheck,
      ],
      ['Bank', profile.bankName || '—', CreditCard],
      ['Account holder', profile.accountHolderName || '—', CreditCard],
      ['Account number', profile.accountNumber ? (reveal ? profile.accountNumber : maskAccount(profile.accountNumber)) : '—', CreditCard],
      ['IFSC code', profile.ifscCode || '—', CreditCard],
      ['UPI ID', profile.upiId || '—', Banknote],
    ],
    [profile, reveal],
  );

  async function save(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      await api('/employees/me', { method: 'PATCH', body: form });
      await refresh();
      setDetail(await api(`/employees/${user._id}`));
      setEditing(false);
      setMessage('Profile details saved.');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function uploadPhoto(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('Choose an image file for your profile photo.');
      return;
    }
    setPhotoBusy(true);
    setError('');
    setMessage('');
    try {
      const body = new FormData();
      body.append('photo', file);
      const result = await api('/employees/me/photo', { method: 'POST', formData: body });
      setDetail((current) => (current ? { ...current, employee: result.user } : current));
      await refresh();
      setMessage('Profile photo updated.');
    } catch (err) {
      setError(err.message);
    } finally {
      setPhotoBusy(false);
    }
  }

  async function removePhoto() {
    setPhotoBusy(true);
    setError('');
    setMessage('');
    try {
      const result = await api('/employees/me/photo', { method: 'DELETE' });
      setDetail((current) => (current ? { ...current, employee: result.user } : current));
      await refresh();
      setMessage('Profile photo removed.');
    } catch (err) {
      setError(err.message);
    } finally {
      setPhotoBusy(false);
    }
  }

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[60]" role="dialog" aria-modal="true">
      <button type="button" className="absolute inset-0 bg-slate-950/45 backdrop-blur-sm" aria-label="Close profile" onClick={onClose} />
      <aside className="absolute inset-y-0 right-0 flex w-full max-w-[460px] flex-col bg-white shadow-2xl">
        <div className="bg-[#0A0E1A] px-6 pb-5 pt-5 text-white">
          <div className="flex items-start justify-between">
            <div className="flex items-center gap-3">
              <Avatar name={profile.name} src={profile.profilePhoto} size="h-14 w-14" />
              <div>
                <p className="text-lg font-semibold leading-tight">{profile.name}</p>
                <p className="text-xs uppercase tracking-wide text-teal-300">{profile.designation}</p>
                <p className="mt-0.5 text-xs text-slate-400">
                  {profile.role === 'manager' ? 'Manager' : 'Employee'} · ID {profile.employeeId}
                </p>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <label className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-white/15 bg-white/10 px-2.5 py-1 text-[11px] font-semibold text-white transition hover:bg-white/20 ${photoBusy ? 'pointer-events-none opacity-60' : ''}`}>
                    <Camera size={12} /> {photoBusy ? 'Updating…' : 'Change photo'}
                    <input type="file" accept="image/*" className="hidden" onChange={uploadPhoto} disabled={photoBusy} />
                  </label>
                  {profile.profilePhoto && (
                    <button
                      type="button"
                      className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 px-2.5 py-1 text-[11px] font-semibold text-slate-300 hover:bg-white/10"
                      onClick={removePhoto}
                      disabled={photoBusy}
                    >
                      <Trash2 size={12} /> Remove
                    </button>
                  )}
                </div>
              </div>
            </div>
            <button type="button" onClick={onClose} className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10" aria-label="Close">
              <X size={18} />
            </button>
          </div>
          <div className="mt-4 flex items-center justify-between rounded-xl bg-white/5 px-4 py-3">
            <div>
              <p className="text-[11px] uppercase tracking-wide text-slate-400">Net balance</p>
              <p className="text-xl font-semibold">{inr(profile.balance)}</p>
            </div>
            <div className="text-right text-xs text-slate-300">
              <p>Loan {inr(profile.loan)}</p>
              <p>Deduction {inr(profile.deduction)}</p>
            </div>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5">
          <div className="space-y-3">
            <Alert>{error}</Alert>
            <Alert tone="ok">{message}</Alert>
          </div>

          <section>
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-400">Employment</h3>
              <Badge value={profile.status || 'Active'} />
            </div>
            <dl className="mt-3 grid grid-cols-2 gap-3">
              <Detail icon={Users} label="Department" value={profile.department || '—'} />
              <Detail icon={CalendarDays} label="Joining date" value={prettyDate(profile.joiningDate)} />
              <Detail icon={UserRound} label="Reporting manager" value={managerName} />
              <Detail icon={Banknote} label="Monthly salary" value={inr(profile.salary)} />
              <Detail icon={CreditCard} label="Pay mode" value={profile.salaryTemplate || '—'} />
              <Detail icon={Users} label="Branch" value={profile.branch || '—'} />
              <Detail icon={MapPin} label="Work location" value={profile.location || '—'} />
            </dl>
          </section>

          {manager && (
            <section className="mt-5">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-400">Reporting manager</h3>
              <div className="mt-3 rounded-xl border border-slate-200 px-4 py-3">
                <p className="text-sm font-semibold text-slate-900">{manager.name}</p>
                <p className="mt-0.5 text-xs font-medium uppercase tracking-wide text-teal-700">{manager.designation}</p>
                {manager.email && (
                  <a className="mt-1 block text-sm text-slate-600 hover:text-teal-700" href={`mailto:${manager.email}`}>
                    {manager.email}
                  </a>
                )}
                <p className="mt-1 text-xs text-slate-400">Manager code {manager.employeeCode || manager.employeeId}</p>
              </div>
            </section>
          )}

          {summary && (
            <section className="mt-5">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-400">Task &amp; leave snapshot</h3>
              <div className="mt-3 grid grid-cols-3 gap-2 text-center">
                <MiniStat label="Pending tasks" value={summary.tasks.pending} />
                <MiniStat label="Completed" value={summary.tasks.completed} />
                <MiniStat label="Advance due" value={inr(summary.advances.monthlyInstallment)} />
              </div>
            </section>
          )}

          <section className="mt-5">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-400">Personal &amp; bank details</h3>
              <div className="flex items-center gap-2">
                <button type="button" className="text-xs font-semibold text-slate-500 hover:text-slate-800" onClick={() => setReveal((value) => !value)}>
                  {reveal ? 'Mask IDs' : 'Show IDs'}
                </button>
                <button
                  type="button"
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                  onClick={() => {
                    setEditing((value) => !value);
                    setForm(toForm(profile));
                    setError('');
                    setMessage('');
                  }}
                >
                  <Pencil size={13} /> {editing ? 'Close editor' : 'Edit'}
                </button>
              </div>
            </div>

            {editing ? (
              <form onSubmit={save} className="mt-3 grid gap-3 sm:grid-cols-2">
                <FormField label="Email"><input type="email" className={inputClass} value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} /></FormField>
                <FormField label="Phone"><input className={inputClass} value={form.phone} onChange={(event) => setForm({ ...form, phone: event.target.value })} /></FormField>
                <FormField label="Alternative phone"><input className={inputClass} value={form.altPhone} onChange={(event) => setForm({ ...form, altPhone: event.target.value })} /></FormField>
                <FormField label="Emergency contact name"><input className={inputClass} value={form.emergencyContactName} onChange={(event) => setForm({ ...form, emergencyContactName: event.target.value })} /></FormField>
                <FormField label="Emergency phone"><input className={inputClass} value={form.emergencyContactPhone} onChange={(event) => setForm({ ...form, emergencyContactPhone: event.target.value })} /></FormField>
                <FormField label="Address" wide><input className={inputClass} value={form.address} onChange={(event) => setForm({ ...form, address: event.target.value })} /></FormField>
                <FormField label="Bank name"><input className={inputClass} value={form.bankName} onChange={(event) => setForm({ ...form, bankName: event.target.value })} /></FormField>
                <FormField label="Account holder"><input className={inputClass} value={form.accountHolderName} onChange={(event) => setForm({ ...form, accountHolderName: event.target.value })} /></FormField>
                <FormField label="Account number"><input className={inputClass} value={form.accountNumber} onChange={(event) => setForm({ ...form, accountNumber: event.target.value })} /></FormField>
                <FormField label="IFSC code"><input className={inputClass} value={form.ifscCode} onChange={(event) => setForm({ ...form, ifscCode: event.target.value })} /></FormField>
                <FormField label="UPI ID"><input className={inputClass} value={form.upiId} onChange={(event) => setForm({ ...form, upiId: event.target.value })} /></FormField>
                <FormField label="PAN"><input className={inputClass} value={form.panNumber} onChange={(event) => setForm({ ...form, panNumber: event.target.value })} /></FormField>
                <FormField label="Aadhaar"><input className={inputClass} value={form.aadhaarNumber} onChange={(event) => setForm({ ...form, aadhaarNumber: event.target.value })} /></FormField>
                <div className="sm:col-span-2 flex justify-end gap-2 pt-1">
                  <button type="button" className={btnGhost} onClick={() => setEditing(false)}>Cancel</button>
                  <button type="submit" className={btnPrimary} disabled={busy}>
                    <Save size={15} /> {busy ? 'Saving…' : 'Save details'}
                  </button>
                </div>
              </form>
            ) : (
              <dl className="mt-3 space-y-2">
                {personalRows.map(([label, value, Icon]) => (
                  <div key={label} className="flex items-start gap-3 rounded-xl bg-slate-50 px-3 py-2.5">
                    <Icon size={15} className="mt-0.5 text-teal-700" />
                    <div className="min-w-0 flex-1">
                      <dt className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">{label}</dt>
                      <dd className="text-sm text-slate-700 break-words">{value}</dd>
                    </div>
                  </div>
                ))}
              </dl>
            )}
          </section>

          <section className="mt-5 border-t border-slate-100 pt-5">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-400">Account security</h3>
            <button
              type="button"
              className={`${btnGhost} mt-3 w-full`}
              onClick={() => setPasswordOpen(true)}
            >
              <KeyRound size={15} /> Change password
            </button>
          </section>
        </div>
      </aside>
      <PasswordChangeModal open={passwordOpen} onClose={() => setPasswordOpen(false)} />
    </div>
  );
}

function Detail({ icon: Icon, label, value }) {
  return (
    <div className="rounded-xl border border-slate-200 px-3 py-2.5">
      <dt className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
        <Icon size={13} className="text-teal-700" /> {label}
      </dt>
      <dd className="mt-1 text-sm font-medium text-slate-800 break-words">{value}</dd>
    </div>
  );
}

function MiniStat({ label, value }) {
  return (
    <div className="rounded-xl bg-slate-50 px-2 py-2.5">
      <p className="text-sm font-semibold text-slate-900">{value}</p>
      <p className="mt-0.5 text-[10px] font-medium uppercase tracking-wide text-slate-400">{label}</p>
    </div>
  );
}

function FormField({ label, children, wide }) {
  return (
    <label className={wide ? 'sm:col-span-2 block' : 'block'}>
      <span className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-slate-500">{label}</span>
      {children}
    </label>
  );
}
