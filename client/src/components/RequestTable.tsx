import { useNavigate } from "react-router-dom";
import { categoryLabel, formatDate } from "../lib/format";
import type { SpendRequest } from "../lib/types";
import { SourceBadge, StatusBadge } from "./Badges";

interface Props {
  requests: SpendRequest[];
  showSubmitter: boolean;
  freshIds: Set<number>;
}

export function RequestTable({ requests, showSubmitter, freshIds }: Props) {
  const navigate = useNavigate();

  if (requests.length === 0) {
    return (
      <div className="px-6 py-14 text-center">
        <p className="font-medium text-slate-700">No requests here yet</p>
        <p className="mt-1 text-sm text-slate-500">
          Ask Claude to “submit this receipt as an expense”, or create one manually.
        </p>
      </div>
    );
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
          <tr>
            <th className="px-4 py-3 font-medium">Request</th>
            {showSubmitter && <th className="px-4 py-3 font-medium">Submitted by</th>}
            <th className="px-4 py-3 font-medium">Category</th>
            <th className="px-4 py-3 font-medium">Date</th>
            <th className="px-4 py-3 text-right font-medium">Amount</th>
            <th className="px-4 py-3 font-medium">Status</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {requests.map((r) => (
            <tr
              key={r.id}
              onClick={() => navigate(`/requests/${r.id}`)}
              className={`cursor-pointer transition hover:bg-slate-50 ${freshIds.has(r.id) ? "row-arrive" : ""}`}
            >
              <td className="px-4 py-3">
                <div className="font-medium text-slate-900">{r.title}</div>
                <div className="mt-0.5 flex items-center gap-2 text-xs text-slate-500">
                  <span>#{r.id}</span>
                  <span>·</span>
                  <span>{r.vendor}</span>
                  <SourceBadge source={r.source} />
                </div>
              </td>
              {showSubmitter && <td className="px-4 py-3 text-slate-700">{r.created_by.name}</td>}
              <td className="px-4 py-3 text-slate-700">{categoryLabel(r.category)}</td>
              <td className="whitespace-nowrap px-4 py-3 text-slate-700">{formatDate(r.expense_date)}</td>
              <td className="whitespace-nowrap px-4 py-3 text-right font-medium tabular-nums">{r.amount_display}</td>
              <td className="px-4 py-3">
                <StatusBadge status={r.status} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
