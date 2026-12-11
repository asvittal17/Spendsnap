export type Role = "employee" | "manager";
export type Status = "pending" | "approved" | "rejected";
export type Source = "claude" | "dashboard";

export interface User {
  id: number;
  name: string;
  email: string;
  role: Role;
}

export interface SpendRequest {
  id: number;
  title: string;
  vendor: string;
  amount_paise: number;
  amount: string;
  amount_display: string;
  currency: "INR";
  expense_date: string;
  category: string;
  note: string | null;
  status: Status;
  source: Source;
  created_by: { id: number; name: string };
  decided_by: { id: number; name: string } | null;
  decided_at: string | null;
  decision_reason: string | null;
  created_at: string;
  updated_at: string;
}

export interface AuditEntry {
  id: number;
  action: "created" | "updated" | "approved" | "rejected";
  source: Source;
  actor: { id: number; name: string; role: Role };
  changes: Record<string, unknown> | null;
  created_at: string;
}

export interface Money {
  paise: number;
  display: string;
}

export interface SpendSummary {
  month: string;
  scope: "mine" | "team";
  total_spent: Money;
  pending_amount: Money;
  counts: { approved: number; pending: number; rejected: number };
  by_category: Array<{
    category: string;
    spent: Money;
    pending: Money;
    budget: Money | null;
    budget_used_percent: number | null;
  }>;
}

export interface McpTokenInfo {
  hint: string;
  created_at: string;
  last_used_at: string | null;
}
