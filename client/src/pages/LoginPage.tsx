import { useState, type FormEvent } from "react";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import { Logo } from "../components/Layout";
import { useAuth } from "../context/AuthContext";
import { ApiError } from "../lib/api";
import type { Role } from "../lib/types";

const DEMO = [
  { label: "Employee", who: "Arjun Mehta", email: "employee@spendsnap.app", password: "Employee@123", can: "Submit & edit own requests" },
  { label: "Manager", who: "Kavya Rao", email: "manager@spendsnap.app", password: "Manager@123", can: "Review, approve & reject" },
];

type Mode = "signin" | "signup";

export function LoginPage() {
  const { user, login, register } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [mode, setMode] = useState<Mode>("signin");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<Role>("employee");
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [hint, setHint] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const from = (location.state as { from?: string } | null)?.from ?? "/";
  if (user) return <Navigate to={from} replace />;

  function switchMode(next: Mode) {
    setMode(next);
    setError(null);
    setFieldErrors({});
    setHint(null);
  }

  function fillDemo(d: (typeof DEMO)[number]) {
    switchMode("signin");
    setEmail(d.email);
    setPassword(d.password);
    setHint(`${d.label} details filled in. Click Sign in to continue.`);
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setFieldErrors({});
    try {
      if (mode === "signin") await login(email, password);
      else await register({ name, email, password, role });
      navigate(from, { replace: true });
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
        setFieldErrors(err.fields ?? {});
      } else {
        setError(mode === "signin" ? "Could not sign in" : "Could not create account");
      }
    } finally {
      setBusy(false);
    }
  }

  const fieldError = (k: string) => fieldErrors[k] && <p className="mt-1 text-xs text-rose-600">{fieldErrors[k]}</p>;

  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <div className="hidden flex-col justify-between bg-gradient-to-br from-brand-700 to-indigo-900 p-12 text-white lg:flex">
        <div className="flex items-center gap-2">
          <img src="/favicon.svg" alt="" className="h-8 w-8 rounded-lg ring-2 ring-white/30" />
          <span className="text-xl font-semibold">SpendSnap</span>
        </div>
        <div>
          <h1 className="text-4xl font-semibold leading-tight">
            Snap a receipt in Claude.
            <br />
            Approve it here.
          </h1>
          <p className="mt-4 max-w-md text-indigo-100">
            Your team’s Claude reads receipts and files expense requests. SpendSnap keeps the records, routes
            approvals to managers and tracks spend against budget — with no AI running inside the app.
          </p>
        </div>
        <p className="text-sm text-indigo-200">Claude does the thinking · SpendSnap does the rest</p>
      </div>

      <div className="flex items-center justify-center p-6">
        <div className="w-full max-w-sm">
          <div className="mb-8 lg:hidden">
            <Logo />
          </div>

          <div className="mb-6 grid grid-cols-2 rounded-lg bg-slate-100 p-1 text-sm font-medium">
            {(["signin", "signup"] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => switchMode(m)}
                className={`rounded-md py-2 transition ${mode === m ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-800"}`}
              >
                {m === "signin" ? "Sign in" : "Create account"}
              </button>
            ))}
          </div>

          <h2 className="text-2xl font-semibold">{mode === "signin" ? "Welcome back" : "Create your account"}</h2>
          <p className="mt-1 text-sm text-slate-500">
            {mode === "signin"
              ? "Enter your email and password, or use a demo account."
              : "Join your team on SpendSnap as an employee or a manager."}
          </p>

          <form onSubmit={submit} className="mt-6 space-y-4">
            {mode === "signup" && (
              <div>
                <label className="label" htmlFor="name">Full name</label>
                <input id="name" className="input" value={name} onChange={(e) => setName(e.target.value)} required minLength={2} maxLength={80} autoComplete="name" />
                {fieldError("name")}
              </div>
            )}
            <div>
              <label className="label" htmlFor="email">Email</label>
              <input id="email" type="email" className="input" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete={mode === "signin" ? "username" : "email"} />
              {fieldError("email")}
            </div>
            <div>
              <label className="label" htmlFor="password">Password</label>
              <input
                id="password"
                type="password"
                className="input"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                minLength={mode === "signup" ? 8 : 1}
                autoComplete={mode === "signin" ? "current-password" : "new-password"}
              />
              {mode === "signup" && !fieldErrors.password && <p className="mt-1 text-xs text-slate-500">At least 8 characters.</p>}
              {fieldError("password")}
            </div>
            {mode === "signup" && (
              <div>
                <span className="label">Role</span>
                <div className="grid grid-cols-2 gap-2">
                  {(["employee", "manager"] as const).map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setRole(r)}
                      className={`rounded-lg border px-3 py-2 text-left text-sm transition ${
                        role === r ? "border-brand-500 bg-brand-50 ring-2 ring-brand-100" : "border-slate-300 bg-white hover:bg-slate-50"
                      }`}
                    >
                      <div className="font-medium capitalize">{r}</div>
                      <div className="text-xs text-slate-500">{r === "employee" ? "Submit expenses" : "Approve & reject"}</div>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {hint && !error && <p className="rounded-lg bg-brand-50 px-3 py-2 text-sm text-brand-700">{hint}</p>}
            {error && <p className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p>}

            <button className="btn-primary w-full" disabled={busy}>
              {busy ? (mode === "signin" ? "Signing in…" : "Creating account…") : mode === "signin" ? "Sign in" : "Create account"}
            </button>
          </form>

          {mode === "signin" && (
            <>
              <div className="my-6 flex items-center gap-3 text-xs text-slate-400">
                <div className="h-px flex-1 bg-slate-200" /> demo accounts <div className="h-px flex-1 bg-slate-200" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                {DEMO.map((d) => (
                  <button
                    key={d.label}
                    type="button"
                    onClick={() => fillDemo(d)}
                    className="card p-3 text-left transition hover:border-brand-500 hover:ring-2 hover:ring-brand-100"
                  >
                    <div className="text-sm font-semibold">{d.label}</div>
                    <div className="text-xs text-slate-500">{d.who}</div>
                    <div className="mt-1 text-[11px] text-slate-400">{d.can}</div>
                  </button>
                ))}
              </div>
              <p className="mt-3 text-center text-xs text-slate-400">Clicking a demo account fills in its email and password.</p>
            </>
          )}

          <p className="mt-6 text-center text-sm text-slate-500">
            {mode === "signin" ? "New to SpendSnap? " : "Already have an account? "}
            <button type="button" className="font-medium text-brand-600 hover:underline" onClick={() => switchMode(mode === "signin" ? "signup" : "signin")}>
              {mode === "signin" ? "Create an account" : "Sign in"}
            </button>
          </p>
        </div>
      </div>
    </div>
  );
}
