import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { KeyRound, LogOut, ShieldCheck } from 'lucide-react';
import { api } from '../api';
import { useAuth } from '../context/AuthContext';
import { Alert, Modal, btnGhost, btnPrimary, inputClass, labelClass } from './ui';

export function PasswordForm({ onDone }) {
  const { refresh } = useAuth();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event) {
    event.preventDefault();
    setError('');
    setMessage('');
    if (newPassword !== confirmPassword) {
      setError('New password and confirmation do not match');
      return;
    }
    setBusy(true);
    try {
      await api('/auth/change-password', {
        method: 'POST',
        body: { currentPassword, newPassword },
      });
      await refresh();
      setMessage('Password updated successfully.');
      onDone?.();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <Alert>{error}</Alert>
      <Alert tone="ok">{message}</Alert>
      <label className="block">
        <span className={labelClass}>Current or temporary password</span>
        <input
          className={inputClass}
          type="password"
          required
          autoComplete="current-password"
          value={currentPassword}
          onChange={(event) => setCurrentPassword(event.target.value)}
        />
      </label>
      <label className="block">
        <span className={labelClass}>New password</span>
        <input
          className={inputClass}
          type="password"
          required
          minLength={6}
          autoComplete="new-password"
          value={newPassword}
          onChange={(event) => setNewPassword(event.target.value)}
          placeholder="At least 6 characters"
        />
      </label>
      <label className="block">
        <span className={labelClass}>Confirm new password</span>
        <input
          className={inputClass}
          type="password"
          required
          minLength={6}
          autoComplete="new-password"
          value={confirmPassword}
          onChange={(event) => setConfirmPassword(event.target.value)}
        />
      </label>
      <button type="submit" className={`${btnPrimary} w-full`} disabled={busy}>
        <ShieldCheck size={16} /> {busy ? 'Updating…' : 'Update password'}
      </button>
    </form>
  );
}

export function FirstLoginPasswordChange() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  return (
    <div className="grid min-h-screen place-items-center bg-[#f4f6fb] px-5 py-10">
      <div className="w-full max-w-lg rounded-3xl border border-slate-200 bg-white p-7 shadow-sm">
        <div className="grid h-11 w-11 place-items-center rounded-2xl bg-[#0A0E1A] font-bold text-teal-300">
          KP
        </div>
        <p className="mt-5 text-xs font-semibold uppercase tracking-[0.16em] text-teal-700">
          First sign-in security
        </p>
        <h1 className="mt-1 text-2xl font-semibold text-slate-900">
          Set your own password
        </h1>
        <p className="mt-2 text-sm text-slate-500">
          Your administrator created this account
          {user?.name ? ` for ${user.name}` : ''}. Replace the temporary password before
          opening your workspace.
        </p>
        <div className="mt-3 rounded-xl bg-slate-50 px-4 py-3 text-sm text-slate-600">
          {user?.email} · {user?.employeeCode || user?.employeeId}
        </div>
        <div className="mt-5">
          <PasswordForm />
        </div>
        <button
          type="button"
          className={`${btnGhost} mt-4 w-full`}
          onClick={() => {
            logout();
            navigate('/login', { replace: true });
          }}
        >
          <LogOut size={16} /> Sign out
        </button>
      </div>
    </div>
  );
}

export default function PasswordChangeModal({ open, onClose }) {
  if (!open) return null;
  return (
    <Modal title="Change password" onClose={onClose}>
      <div className="mb-4 flex items-start gap-3 rounded-xl bg-teal-50 px-4 py-3 text-sm text-teal-900">
        <KeyRound size={17} className="mt-0.5 shrink-0" />
        <p>Confirm your current password, then choose a new one with at least 6 characters.</p>
      </div>
      <PasswordForm onDone={onClose} />
    </Modal>
  );
}
