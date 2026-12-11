import { useCallback, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { SparkIcon } from "../components/Badges";
import { RequestTable } from "../components/RequestTable";
import { CategoryBreakdown, SummaryCards } from "../components/SummaryCards";
import { useAuth } from "../context/AuthContext";
import { usePolling } from "../hooks/usePolling";
import { api } from "../lib/api";
import { currentMonth, monthLabel, shiftMonth } from "../lib/format";
import type { SpendRequest, SpendSummary, Status } from "../lib/types";

const FILTERS: Array<{ key: Status | "all"; label: string }> = [
  { key: "all", label: "All" },
  { key: "pending", label: "Pending" },
  { key: "approved", label: "Approved" },
  { key: "rejected", label: "Rejected" },
];

export function DashboardPage() {
  const { user } = useAuth();
  const isManager = user?.role === "manager";
  const [filter, setFilter] = useState<Status | "all">(isManager ? "pending" : "all");
  const [month, setMonth] = useState(currentMonth());
  const [requests, setRequests] = useState<SpendRequest[] | null>(null);
  const [summary, setSummary] = useState<SpendSummary | null>(null);
  const [freshIds, setFreshIds] = useState<Set<number>>(new Set());
  const [toast, setToast] = useState<SpendRequest | null>(null);
  const [error, setError] = useState<string | null>(null);
  const knownIds = useRef<Set<number> | null>(null);

  const load = useCallback(async () => {
    try {
      const [all, s] = await Promise.all([api.listRequests(), api.summary(month)]);
      setError(null);
      // Detect requests that arrived since the last refresh (e.g. just created from Claude).
      if (knownIds.current) {
        const arrived = all.requests.filter((r) => !knownIds.current!.has(r.id));
        if (arrived.length) {
          setFreshIds(new Set(arrived.map((r) => r.id)));
          const fromClaude = arrived.find((r) => r.source === "claude");
          if (fromClaude) setToast(fromClaude);
        }
      }
      knownIds.current = new Set(all.requests.map((r) => r.id));
      setRequests(all.requests);
      setSummary(s.summary);
    } catch {
      setError("Couldn't refresh. Retrying…");
    }
  }, [month]);

  usePolling(load, 4000, [load]);

  const visible = (requests ?? []).filter((r) => filter === "all" || r.status === filter);
  const counts = (requests ?? []).reduce<Record<string, number>>((acc, r) => {
    acc[r.status] = (acc[r.status] ?? 0) + 1;
    acc.all = (acc.all ?? 0) + 1;
    return acc;
  }, {});

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            {isManager ? "Team expense requests" : "My expense requests"}
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            {isManager
              ? "Review what your team submitted — from Claude or the dashboard."
              : "Submit receipts from Claude; track their approval here."}
          </p>
        </div>
        <Link to="/new" className="btn-primary">
          + New request
        </Link>
      </div>

      {toast && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-orange-200 bg-orange-50 px-4 py-3 text-sm">
          <div className="flex items-center gap-2 text-orange-800">
            <SparkIcon className="h-4 w-4" />
            <span>
              New from Claude: <strong>{toast.title}</strong> · {toast.amount_display}
            </span>
          </div>
          <div className="flex gap-2">
            <Link to={`/requests/${toast.id}`} className="font-medium text-orange-800 underline">
              Open
            </Link>
            <button className="text-orange-700" onClick={() => setToast(null)} aria-label="Dismiss">
              ✕
            </button>
          </div>
        </div>
      )}

      <section className="space-y-4">
        <div className="flex items-center gap-2">
          <button className="btn-secondary px-2.5 py-1" onClick={() => setMonth((m) => shiftMonth(m, -1))} aria-label="Previous month">
            ‹
          </button>
          <span className="min-w-36 text-center text-sm font-medium">{monthLabel(month)}</span>
          <button
            className="btn-secondary px-2.5 py-1"
            onClick={() => setMonth((m) => shiftMonth(m, 1))}
            disabled={month >= currentMonth()}
            aria-label="Next month"
          >
            ›
          </button>
          <span className="ml-2 text-xs text-slate-500">
            {summary?.scope === "team" ? "Whole team" : "Your requests"} · by expense date
          </span>
        </div>
        {summary ? <SummaryCards summary={summary} /> : <SkeletonCards />}
      </section>

      <div className="grid gap-6 lg:grid-cols-3">
        <section className="card lg:col-span-2">
          <div className="flex flex-wrap items-center gap-1 border-b border-slate-200 px-3 py-2">
            {FILTERS.map((f) => (
              <button
                key={f.key}
                onClick={() => setFilter(f.key)}
                className={`rounded-lg px-3 py-1.5 text-sm font-medium transition ${
                  filter === f.key ? "bg-slate-900 text-white" : "text-slate-600 hover:bg-slate-100"
                }`}
              >
                {f.label}
                <span className={`ml-1.5 text-xs ${filter === f.key ? "text-slate-300" : "text-slate-400"}`}>
                  {counts[f.key] ?? 0}
                </span>
              </button>
            ))}
            <span className="ml-auto flex items-center gap-1.5 pr-2 text-xs text-slate-400">
              <span className={`h-1.5 w-1.5 rounded-full ${error ? "bg-rose-500" : "bg-emerald-500"}`} />
              {error ?? "Live"}
            </span>
          </div>
          {requests ? (
            <RequestTable requests={visible} showSubmitter={isManager} freshIds={freshIds} />
          ) : (
            <div className="p-10 text-center text-sm text-slate-400">Loading…</div>
          )}
        </section>

        <aside className="card h-fit p-5">
          <h2 className="mb-4 font-semibold">{isManager ? "Spend vs budget" : "Spend by category"}</h2>
          {summary ? <CategoryBreakdown summary={summary} /> : <div className="h-40 animate-pulse rounded-lg bg-slate-100" />}
        </aside>
      </div>
    </div>
  );
}

function SkeletonCards() {
  return (
    <div className="grid gap-4 sm:grid-cols-3">
      {[0, 1, 2].map((i) => (
        <div key={i} className="card h-[108px] animate-pulse bg-slate-100" />
      ))}
    </div>
  );
}
