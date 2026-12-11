import { categoryLabel } from "../lib/format";
import type { SpendSummary } from "../lib/types";

export function SummaryCards({ summary }: { summary: SpendSummary }) {
  const cards = [
    {
      label: "Total spent",
      value: summary.total_spent.display,
      hint: `${summary.counts.approved} approved`,
      accent: "text-emerald-700",
    },
    {
      label: "Pending amount",
      value: summary.pending_amount.display,
      hint: `${summary.counts.pending} awaiting approval`,
      accent: "text-amber-700",
    },
    {
      label: "Rejected",
      value: String(summary.counts.rejected),
      hint: "Not counted as spend",
      accent: "text-rose-700",
    },
  ];
  return (
    <div className="grid gap-4 sm:grid-cols-3">
      {cards.map((c) => (
        <div key={c.label} className="card p-5">
          <div className="text-sm font-medium text-slate-500">{c.label}</div>
          <div className={`mt-2 text-2xl font-semibold tabular-nums ${c.accent}`}>{c.value}</div>
          <div className="mt-1 text-xs text-slate-500">{c.hint}</div>
        </div>
      ))}
    </div>
  );
}

export function CategoryBreakdown({ summary }: { summary: SpendSummary }) {
  const rows = summary.by_category.filter((r) => r.spent.paise > 0 || r.pending.paise > 0 || r.budget);
  if (rows.length === 0) {
    return <p className="text-sm text-slate-500">No spend recorded this month.</p>;
  }
  const maxSpent = Math.max(...rows.map((r) => r.spent.paise + r.pending.paise), 1);

  return (
    <ul className="space-y-3">
      {rows.map((r) => {
        const pct = r.budget_used_percent;
        const width = r.budget
          ? Math.min(100, (r.spent.paise / Math.max(r.budget.paise, 1)) * 100)
          : (r.spent.paise / maxSpent) * 100;
        const pendingWidth = r.budget
          ? Math.min(100 - width, (r.pending.paise / Math.max(r.budget.paise, 1)) * 100)
          : (r.pending.paise / maxSpent) * 100;
        const over = pct !== null && pct > 100;
        return (
          <li key={r.category}>
            <div className="mb-1 flex items-baseline justify-between gap-2 text-sm">
              <span className="font-medium text-slate-700">{categoryLabel(r.category)}</span>
              <span className="tabular-nums text-slate-500">
                <span className="font-medium text-slate-800">{r.spent.display}</span>
                {r.budget && <> / {r.budget.display}</>}
                {pct !== null && (
                  <span className={`ml-2 text-xs ${over ? "font-semibold text-rose-600" : ""}`}>{pct}%</span>
                )}
              </span>
            </div>
            <div className="flex h-2 overflow-hidden rounded-full bg-slate-100">
              <div className={over ? "bg-rose-500" : "bg-emerald-500"} style={{ width: `${width}%` }} />
              <div className="bg-amber-300" style={{ width: `${pendingWidth}%` }} />
            </div>
          </li>
        );
      })}
      <li className="flex gap-4 pt-1 text-xs text-slate-500">
        <span className="flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-emerald-500" /> Approved
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-amber-300" /> Pending
        </span>
      </li>
    </ul>
  );
}
