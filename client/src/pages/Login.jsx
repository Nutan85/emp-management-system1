import { useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import {
  Alert,
  btnGhost,
  btnPrimary,
  inputClass,
  labelClass,
} from "../components/ui";
import { api } from "../api";
import { useAuth } from "../context/AuthContext";
import { homePath } from "../lib/format";

export default function Login() {
  const navigate = useNavigate();
  const { user, login } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [mode, setMode] = useState("login"); // login | forgot1 | forgot2
  const [otp, setOtp] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [info, setInfo] = useState("");

  if (user?.role) return <Navigate to={homePath(user.role)} replace />;

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const account = await login(email, password);
      if (!account?.role) {
        throw new Error(
          "Server kadun user data milala nahi. API URL kinva Backend tapasa.",
        );
      }
      navigate(homePath(account.role), { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function requestOtp(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setInfo("");
    try {
      const result = await api("/auth/forgot-password", {
        method: "POST",
        body: { identifier: email },
      });
      setInfo(
        result.otp
          ? `OTP sent. (Dev mode) Your code is ${result.otp} — valid for ${Math.round(result.expiresInSeconds / 60)} minutes.`
          : result.channel === "sms" || result.channel === "email"
            ? `OTP sent to your registered ${result.channel === "sms" ? "mobile number" : "email address"} — valid for ${Math.round((result.expiresInSeconds || 600) / 60)} minutes.`
            : result.message,
      );
      setMode("forgot2");
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function resetPassword(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const result = await api("/auth/reset-password", {
        method: "POST",
        body: { identifier: email, otp, newPassword },
      });
      setInfo(
        result.message || "Password updated. Sign in with your new password.",
      );
      setMode("login");
      setPassword("");
      setOtp("");
      setNewPassword("");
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
        {mode === "login" ? (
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
              {info && (
                <div className="rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
                  {info}
                </div>
              )}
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
              <button
                type="button"
                className={`${btnGhost} w-full`}
                onClick={() => {
                  setMode("forgot1");
                  setError("");
                  setInfo("");
                }}
              >
                Forgot password? Reset with OTP
              </button>
            </div>
            <p className="mt-5 rounded-xl bg-slate-50 px-4 py-3 text-center text-xs text-slate-500">
              Account creation is managed by your administrator.
            </p>
          </form>
        ) : mode === "forgot1" ? (
          <form
            onSubmit={requestOtp}
            className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-7 shadow-sm"
          >
            <h2 className="text-2xl font-semibold text-slate-900">
              Reset password
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Enter your registered email or phone number — we'll send a 6-digit
              OTP.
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
                  placeholder="you@kpindustries.com or 98765 01002"
                />
              </label>
              <button
                className={`${btnPrimary} w-full`}
                disabled={busy}
                type="submit"
              >
                {busy ? "Sending OTP…" : "Send OTP"}
              </button>
              <button
                type="button"
                className={`${btnGhost} w-full`}
                onClick={() => {
                  setMode("login");
                  setError("");
                }}
              >
                Back to sign in
              </button>
            </div>
          </form>
        ) : (
          <form
            onSubmit={resetPassword}
            className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-7 shadow-sm"
          >
            <h2 className="text-2xl font-semibold text-slate-900">Enter OTP</h2>
            <p className="mt-1 text-sm text-slate-500">
              We sent a 6-digit code to the contact registered for {email}.
            </p>
            <div className="mt-6 space-y-4">
              <Alert>{error}</Alert>
              {info && (
                <div className="rounded-xl bg-sky-50 px-4 py-3 text-sm text-sky-800">
                  {info}
                </div>
              )}
              <label className="block">
                <span className={labelClass}>6-digit OTP</span>
                <input
                  className={inputClass}
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  value={otp}
                  onChange={(event) =>
                    setOtp(event.target.value.replace(/\D/g, ""))
                  }
                  required
                  placeholder="123456"
                />
              </label>
              <label className="block">
                <span className={labelClass}>New password</span>
                <input
                  className={inputClass}
                  type="password"
                  value={newPassword}
                  onChange={(event) => setNewPassword(event.target.value)}
                  required
                  minLength={6}
                  autoComplete="new-password"
                  placeholder="At least 6 characters"
                />
              </label>
              <button
                className={`${btnPrimary} w-full`}
                disabled={busy}
                type="submit"
              >
                {busy ? "Updating…" : "Reset password"}
              </button>
              <button
                type="button"
                className={`${btnGhost} w-full`}
                onClick={() => {
                  setMode("forgot1");
                  setError("");
                }}
              >
                Resend OTP
              </button>
            </div>
          </form>
        )}
      </section>
    </div>
  );
}
