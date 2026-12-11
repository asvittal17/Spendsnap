import { useState, type FormEvent } from "react";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import { Logo } from "../components/Layout";
import { useAuth } from "../context/AuthContext";
import { ApiError } from "../lib/api";

const DEMO = [
  { label: "Employee", who: "Arjun Mehta", email: "employee@spendsnap.app", password: "Employee@123", can: "Submit & edit own requests" },
  { label: "Manager", who: "Kavya Rao", email: "manager@spendsnap.app", password: "Manager@123", can: "Review, approve & reject" },
];

export function LoginPage() {
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const from = (location.state as { from?: string } | null)?.from ?? "/";
  if (user) return <Navigate to={from} replace />;

  async function submit(e?: FormEvent, creds?: { email: string; password: string }) {
    e?.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await login(creds?.email ?? email, creds?.password ?? password);
      navigate(from, { replace: true });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not sign in");
    } finally {
      setBusy(false);
    }
  }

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
          <h2 className="text-2xl font-semibold">Sign in</h2>
          <p className="mt-1 text-sm text-slate-500">Use a demo account below or your own credentials.</p>

          <div className="mt-6 grid grid-cols-2 gap-3">
            {DEMO.map((d) => (
              <button
                key={d.label}
                type="button"
                disabled={busy}
                onClick={() => submit(undefined, d)}
                className="card p-3 text-left transition hover:border-brand-500 hover:ring-2 hover:ring-brand-100"
              >
                <div className="text-sm font-semibold">{d.label}</div>
                <div className="text-xs text-slate-500">{d.who}</div>
                <div className="mt-1 text-[11px] text-slate-400">{d.can}</div>
              </button>
            ))}
          </div>

          <div className="my-6 flex items-center gap-3 text-xs text-slate-400">
            <div className="h-px flex-1 bg-slate-200" /> or <div className="h-px flex-1 bg-slate-200" />
          </div>

          <form onSubmit={submit} className="space-y-4">
            <div>
              <label className="label" htmlFor="email">Email</label>
              <input id="email" type="email" className="input" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="username" />
            </div>
            <div>
              <label className="label" htmlFor="password">Password</label>
              <input id="password" type="password" className="input" value={password} onChange={(e) => setPassword(e.target.value)} required autoComplete="current-password" />
            </div>
            {error && <p className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p>}
            <button className="btn-primary w-full" disabled={busy}>
              {busy ? "Signing in…" : "Sign in"}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
