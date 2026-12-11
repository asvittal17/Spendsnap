import { useState, type FormEvent } from "react";
import type { RequestFields } from "../lib/api";
import { CATEGORIES, categoryLabel, todayInIndia } from "../lib/format";

interface Props {
  initial: RequestFields;
  disabled?: boolean;
  submitLabel: string;
  errors?: Record<string, string>;
  onSubmit: (fields: RequestFields) => Promise<void>;
  onCancel?: () => void;
}

export function RequestForm({ initial, disabled, submitLabel, errors = {}, onSubmit, onCancel }: Props) {
  const [fields, setFields] = useState<RequestFields>(initial);
  const [saving, setSaving] = useState(false);
  const set = (k: keyof RequestFields) => (e: { target: { value: string } }) =>
    setFields((f) => ({ ...f, [k]: e.target.value }));

  const dirty = (Object.keys(initial) as Array<keyof RequestFields>).some(
    (k) => (initial[k] ?? "") !== (fields[k] ?? ""),
  );

  async function handle(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await onSubmit(fields);
    } finally {
      setSaving(false);
    }
  }

  const err = (k: string) => errors[k] && <p className="mt-1 text-xs text-rose-600">{errors[k]}</p>;

  return (
    <form onSubmit={handle} className="space-y-4">
      <div>
        <label className="label" htmlFor="title">Title</label>
        <input id="title" className="input" value={fields.title} onChange={set("title")} disabled={disabled} required maxLength={120} />
        {err("title")}
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="vendor">Vendor</label>
          <input id="vendor" className="input" value={fields.vendor} onChange={set("vendor")} disabled={disabled} required maxLength={120} />
          {err("vendor")}
        </div>
        <div>
          <label className="label" htmlFor="amount">Amount (₹ INR)</label>
          <div className="relative">
            <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-sm text-slate-400">₹</span>
            <input
              id="amount"
              className="input pl-7 tabular-nums"
              inputMode="decimal"
              value={fields.amount}
              onChange={set("amount")}
              disabled={disabled}
              required
              pattern="^\d+(\.\d{1,2})?$"
              title="A positive amount with up to 2 decimals, e.g. 1250.50"
              placeholder="0.00"
            />
          </div>
          {err("amount")}
        </div>
        <div>
          <label className="label" htmlFor="date">Expense date</label>
          <input id="date" type="date" className="input" value={fields.expense_date} max={todayInIndia()} onChange={set("expense_date")} disabled={disabled} required />
          {err("expense_date")}
        </div>
        <div>
          <label className="label" htmlFor="category">Category</label>
          <select id="category" className="input" value={fields.category} onChange={set("category")} disabled={disabled} required>
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {categoryLabel(c)}
              </option>
            ))}
          </select>
          {err("category")}
        </div>
      </div>
      <div>
        <label className="label" htmlFor="note">Note (optional)</label>
        <textarea id="note" className="input min-h-20" value={fields.note ?? ""} onChange={set("note")} disabled={disabled} maxLength={1000} />
        {err("note")}
      </div>
      {!disabled && (
        <div className="flex justify-end gap-2 pt-2">
          {onCancel && (
            <button type="button" className="btn-secondary" onClick={onCancel}>
              Cancel
            </button>
          )}
          <button type="submit" className="btn-primary" disabled={saving || !dirty}>
            {saving ? "Saving…" : submitLabel}
          </button>
        </div>
      )}
    </form>
  );
}
