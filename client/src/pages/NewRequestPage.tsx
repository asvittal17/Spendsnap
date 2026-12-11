import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { RequestForm } from "../components/RequestForm";
import { api, ApiError, type RequestFields } from "../lib/api";
import { todayInIndia } from "../lib/format";

const EMPTY: RequestFields = {
  title: "",
  vendor: "",
  amount: "",
  expense_date: todayInIndia(),
  category: "travel",
  note: "",
};

export function NewRequestPage() {
  const navigate = useNavigate();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);

  async function submit(fields: RequestFields) {
    setErrors({});
    setError(null);
    try {
      const { request } = await api.createRequest({ ...fields, note: fields.note || null });
      navigate(`/requests/${request.id}`);
    } catch (err) {
      if (err instanceof ApiError) {
        setErrors(err.fields ?? {});
        setError(err.message);
      }
    }
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <Link to="/" className="text-sm text-slate-500 hover:text-slate-800">← All requests</Link>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight">New expense request</h1>
        <p className="mt-1 text-sm text-slate-500">
          Tip: it’s faster to send Claude a receipt photo — see <Link to="/connect" className="text-brand-600 underline">Connect Claude</Link>.
        </p>
      </div>
      {error && <div className="rounded-lg bg-rose-50 px-4 py-2.5 text-sm text-rose-700">{error}</div>}
      <section className="card p-6">
        <RequestForm initial={EMPTY} submitLabel="Submit for approval" errors={errors} onSubmit={submit} onCancel={() => navigate("/")} />
      </section>
    </div>
  );
}
