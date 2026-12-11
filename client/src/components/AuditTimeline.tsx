import { categoryLabel, formatDateTime } from "../lib/format";
import type { AuditEntry } from "../lib/types";
import { SourceBadge } from "./Badges";

const VERB: Record<AuditEntry["action"], string> = {
  created: "submitted this request",
  updated: "edited",
  approved: "approved",
  rejected: "rejected",
};

const DOT: Record<AuditEntry["action"], string> = {
  created: "bg-brand-500",
  updated: "bg-slate-400",
  approved: "bg-emerald-500",
  rejected: "bg-rose-500",
};

const show = (field: string, v: unknown) => {
  if (v === null || v === undefined || v === "") return "—";
  if (field === "amount") return `₹${Number(v).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  if (field === "category") return categoryLabel(String(v));
  return String(v);
};

export function AuditTimeline({ entries }: { entries: AuditEntry[] }) {
  return (
    <ol className="relative space-y-5 border-l border-slate-200 pl-5">
      {entries.map((e) => {
        const changes = e.changes ?? {};
        const edits = e.action === "updated" ? Object.entries(changes as Record<string, { from: unknown; to: unknown }>) : [];
        const reason = (changes as { reason?: string }).reason;
        return (
          <li key={e.id} className="relative">
            <span className={`absolute -left-[26px] top-1.5 h-3 w-3 rounded-full ring-4 ring-white ${DOT[e.action]}`} />
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span className="font-medium">{e.actor.name}</span>
              <span className="text-slate-600">{VERB[e.action]}</span>
              {e.action !== "approved" && e.action !== "rejected" && <SourceBadge source={e.source} />}
            </div>
            <div className="text-xs text-slate-500">{formatDateTime(e.created_at)}</div>
            {edits.length > 0 && (
              <ul className="mt-2 space-y-1 rounded-lg bg-slate-50 p-2 text-xs">
                {edits.map(([field, c]) => (
                  <li key={field}>
                    <span className="font-medium text-slate-700">{categoryLabel(field)}:</span>{" "}
                    <span className="text-slate-500 line-through">{show(field, c.from)}</span>{" "}
                    → <span className="text-slate-900">{show(field, c.to)}</span>
                  </li>
                ))}
              </ul>
            )}
            {reason && <p className="mt-2 rounded-lg bg-slate-50 p-2 text-xs text-slate-700">“{reason}”</p>}
          </li>
        );
      })}
    </ol>
  );
}
