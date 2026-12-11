import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { AuditTimeline } from "../components/AuditTimeline";
import { SourceBadge, StatusBadge } from "../components/Badges";
import { RequestForm } from "../components/RequestForm";
import { useAuth } from "../context/AuthContext";
import { api, ApiError, type RequestFields } from "../lib/api";
import { categoryLabel, formatDateTime } from "../lib/format";
import type { AuditEntry, SpendRequest } from "../lib/types";

const toFields = (r: SpendRequest): RequestFields => ({
  title: r.title,
  vendor: r.vendor,
  amount: r.amount,
  expense_date: r.expense_date,
  category: r.category,
  note: r.note ?? "",
});

export function RequestDetailPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const [request, setRequest] = useState<SpendRequest | null>(null);
  const [audit, setAudit] = useState<AuditEntry[]>([]);
  const [notFound, setNotFound] = useState(false);
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const [formKey, setFormKey] = useState(0);
  const [reason, setReason] = useState("");
  const [deciding, setDeciding] = useState<"approve" | "reject" | null>(null);

  const load = useCallback(async () => {
    try {
      const data = await api.getRequest(Number(id));
      setRequest(data.request);
      setAudit(data.audit);
    } catch (err) {
      if (err instanceof ApiError && (err.status === 404 || err.status === 400)) setNotFound(true);
    }
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  if (notFound) {
    return (
      <div className="card mx-auto max-w-md p-8 text-center">
        <p className="font-medium">Request not found</p>
        <p className="mt-1 text-sm text-slate-500">It may not exist, or it belongs to someone else.</p>
        <Link to="/" className="btn-secondary mt-4">Back to requests</Link>
      </div>
    );
  }
  if (!request || !user) return <div className="p-10 text-center text-sm text-slate-400">Loading…</div>;

  const isOwner = request.created_by.id === user.id;
  const isManager = user.role === "manager";
  const isPending = request.status === "pending";
  const canEdit = isPending && (isOwner || isManager);
  const canDecide = isPending && isManager && !isOwner;

  async function save(fields: RequestFields) {
    setFormErrors({});
    setMessage(null);
    const original = toFields(request!);
    const changed = Object.fromEntries(
      (Object.keys(fields) as Array<keyof RequestFields>)
        .filter((k) => (fields[k] ?? "") !== (original[k] ?? ""))
        .map((k) => [k, k === "note" ? fields[k] || null : fields[k]]),
    );
    try {
      await api.updateRequest(request!.id, changed);
      await load();
      setFormKey((k) => k + 1);
      setMessage({ kind: "ok", text: "Changes saved" });
    } catch (err) {
      if (err instanceof ApiError) {
        setFormErrors(err.fields ?? {});
        setMessage({ kind: "error", text: err.message });
        if (err.status === 409) void load();
      }
    }
  }

  async function decide(kind: "approve" | "reject") {
    if (kind === "reject" && !reason.trim()) {
      setMessage({ kind: "error", text: "Please add a reason when rejecting" });
      return;
    }
    setDeciding(kind);
    setMessage(null);
    try {
      if (kind === "approve") await api.approve(request!.id, reason.trim() || undefined);
      else await api.reject(request!.id, reason.trim());
      setReason("");
      await load();
      setFormKey((k) => k + 1);
      setMessage({ kind: "ok", text: kind === "approve" ? "Request approved" : "Request rejected" });
    } catch (err) {
      setMessage({ kind: "error", text: err instanceof ApiError ? err.message : "Something went wrong" });
      void load();
    } finally {
      setDeciding(null);
    }
  }

  return (
    <div className="space-y-6">
      <Link to="/" className="text-sm text-slate-500 hover:text-slate-800">
        ← All requests
      </Link>

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-semibold tracking-tight">{request.title}</h1>
            <StatusBadge status={request.status} />
            <SourceBadge source={request.source} />
          </div>
          <p className="mt-1 text-sm text-slate-500">
            #{request.id} · {categoryLabel(request.category)} · submitted by {request.created_by.name} on{" "}
            {formatDateTime(request.created_at)}
          </p>
        </div>
        <div className="text-right">
          <div className="text-3xl font-semibold tabular-nums">{request.amount_display}</div>
          <div className="text-xs text-slate-500">{request.vendor}</div>
        </div>
      </div>

      {message && (
        <div
          className={`rounded-lg px-4 py-2.5 text-sm ${
            message.kind === "ok" ? "bg-emerald-50 text-emerald-800" : "bg-rose-50 text-rose-700"
          }`}
        >
          {message.text}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <section className="card p-6">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="font-semibold">Details</h2>
              {!canEdit && (
                <span className="text-xs text-slate-500">
                  {isPending ? "Only the submitter or a manager can edit" : `Locked — already ${request.status}`}
                </span>
              )}
            </div>
            <RequestForm
              key={`${request.id}-${formKey}`}
              initial={toFields(request)}
              disabled={!canEdit}
              submitLabel="Save changes"
              errors={formErrors}
              onSubmit={save}
            />
          </section>

          {canDecide && (
            <section className="card border-brand-100 p-6 ring-1 ring-brand-100">
              <h2 className="font-semibold">Manager decision</h2>
              <p className="mt-1 text-sm text-slate-500">
                Approved requests count towards spend. Rejected requests are excluded. Both lock the request.
              </p>
              <textarea
                className="input mt-4 min-h-20"
                placeholder="Reason (required to reject, optional to approve)"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                maxLength={500}
              />
              <div className="mt-4 flex justify-end gap-2">
                <button className="btn-danger" disabled={!!deciding} onClick={() => decide("reject")}>
                  {deciding === "reject" ? "Rejecting…" : "Reject"}
                </button>
                <button className="btn-success" disabled={!!deciding} onClick={() => decide("approve")}>
                  {deciding === "approve" ? "Approving…" : `Approve ${request.amount_display}`}
                </button>
              </div>
            </section>
          )}

          {isPending && isManager && isOwner && (
            <p className="text-sm text-slate-500">Another manager must review your own request.</p>
          )}

          {!isPending && request.decided_by && (
            <section className="card p-6">
              <h2 className="font-semibold">Decision</h2>
              <p className="mt-2 text-sm text-slate-700">
                <span className="capitalize">{request.status}</span> by {request.decided_by.name}
                {request.decided_at && <> on {formatDateTime(request.decided_at)}</>}
              </p>
              {request.decision_reason && (
                <p className="mt-2 rounded-lg bg-slate-50 p-3 text-sm text-slate-700">“{request.decision_reason}”</p>
              )}
            </section>
          )}
        </div>

        <aside className="card h-fit p-6">
          <h2 className="mb-4 font-semibold">Activity</h2>
          <AuditTimeline entries={audit} />
        </aside>
      </div>
    </div>
  );
}
