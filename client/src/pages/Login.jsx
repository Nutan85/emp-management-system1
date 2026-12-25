import { useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { Alert, btnPrimary, inputClass, labelClass } from "../components/ui";
import { useAuth } from "../context/AuthContext";
import { homePath } from "../lib/format";

export default function Login() {
  const navigate = useNavigate();
  const { user, login } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  if (user) return <Navigate to={homePath(user.role)} replace />;

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const account = await login(email, password);
      navigate(homePath(account.role), { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <section className="relative hidden overflow-hidden bg-[#0A0E1A] text-white lg:flex lg:flex-col lg:justify-between lg:p-12">
        <div>
          <div className="grid h-12 w-12 place-items-center rounded-2xl bg-teal-400 font-bold text-[#0A0E1A]">
            KP
          </div>
          <p className="mt-10 text-sm font-semibold uppercase tracking-[0.2em] text-teal-300">
            KP Technologies
          </p>
          <h1 className="mt-3 text-4xl font-semibold tracking-tight">
            KP Industries
          </h1>
          <p className="mt-4 max-w-md text-slate-300">
            Attendance, payroll, leave, expenses, tasks, and daily work in one
            place. Sign in once and we take you straight to your workspace.
          </p>
        </div>
        <p className="text-sm text-slate-400">
          Secure role-based access for staff, managers, and administrators.
        </p>
      </section>
      <section className="flex items-center justify-center bg-[#f4f6fb] px-5 py-12">
        <form
          onSubmit={submit}
          className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-7 shadow-sm"
        >
          <div className="grid h-11 w-11 place-items-center rounded-2xl bg-[#0A0E1A] font-bold text-teal-300 lg:hidden">
            KP
          </div>
          <h2 className="mt-3 text-2xl font-semibold text-slate-900">
            Sign in
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Sign in with your company email or phone number.
          </p>
          <div className="mt-6 space-y-4">
            <Alert>{error}</Alert>
            <label className="block">
              <span className={labelClass}>Email or Phone Number</span>
              <input
                className={inputClass}
                type="text"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                required
                autoComplete="username"
                placeholder="you@kpindustries.com or 98765 01002"
              />
            </label>
            <label className="block">
              <span className={labelClass}>Password</span>
              <input
                className={inputClass}
                type="password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                autoComplete="current-password"
                placeholder="Password (optional for Helpers/Welders)"
              />
            </label>
            <button
              className={`${btnPrimary} w-full`}
              disabled={busy}
              type="submit"
            >
              {busy ? "Signing in…" : "Sign in"}
            </button>
          </div>
          <p className="mt-5 rounded-xl bg-slate-50 px-4 py-3 text-center text-xs text-slate-500">
            Account creation is managed by your administrator. Contact KP
            administration if you need access or a password reset.
          </p>
        </form>
      </section>
    </div>
  );
}
