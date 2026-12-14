import type { AuditEntry, McpTokenInfo, SpendRequest, SpendSummary, Status, User } from "./types";

export class ApiError extends Error {
  status: number;
  fields?: Record<string, string>;
  constructor(status: number, message: string, fields?: Record<string, string>) {
    super(message);
    this.status = status;
    this.fields = fields;
  }
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const res = await fetch(`/api${path}`, {
    method,
    credentials: "same-origin",
    headers: body !== undefined ? { "Content-Type": "application/json" } : undefined,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, data.error ?? `Request failed (${res.status})`, data.fields);
  return data as T;
}

export type RequestFields = {
  title: string;
  vendor: string;
  amount: string;
  expense_date: string;
  category: string;
  note: string | null;
};

export const api = {
  me: () => request<{ user: User }>("GET", "/auth/me"),
  login: (email: string, password: string) => request<{ user: User }>("POST", "/auth/login", { email, password }),
  register: (fields: { name: string; email: string; password: string; role: "employee" | "manager" }) =>
    request<{ user: User }>("POST", "/auth/register", fields),
  logout: () => request<{ ok: true }>("POST", "/auth/logout"),

  listRequests: (status?: Status) =>
    request<{ requests: SpendRequest[] }>("GET", `/requests${status ? `?status=${status}` : ""}`),
  getRequest: (id: number) => request<{ request: SpendRequest; audit: AuditEntry[] }>("GET", `/requests/${id}`),
  createRequest: (fields: RequestFields) => request<{ request: SpendRequest }>("POST", "/requests", fields),
  updateRequest: (id: number, fields: Partial<RequestFields>) =>
    request<{ request: SpendRequest }>("PATCH", `/requests/${id}`, fields),
  approve: (id: number, reason?: string) =>
    request<{ request: SpendRequest }>("POST", `/requests/${id}/approve`, { reason }),
  reject: (id: number, reason: string) => request<{ request: SpendRequest }>("POST", `/requests/${id}/reject`, { reason }),

  summary: (month?: string) => request<{ summary: SpendSummary }>("GET", `/summary${month ? `?month=${month}` : ""}`),

  getMcpToken: () => request<{ token: McpTokenInfo | null; mcp_base_url: string }>("GET", "/mcp-token"),
  createMcpToken: () => request<{ mcp_url: string; token: McpTokenInfo }>("POST", "/mcp-token"),
  revokeMcpToken: () => request<{ ok: true }>("DELETE", "/mcp-token"),
};
