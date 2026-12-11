import type pg from "pg";
import { pool, withTransaction } from "../db/pool.js";
import type { Actor, CreateRequestInput, Source, Status, UpdateRequestInput } from "../lib/domain.js";
import { conflict, forbidden, notFound } from "../lib/errors.js";
import { formatINR, paiseToRupeeString, toPaise } from "../lib/money.js";
import { recordAudit } from "./auditService.js";

export interface SpendRequest {
  id: number;
  title: string;
  vendor: string;
  amount_paise: number;
  amount: string; // "1250.50"
  amount_display: string; // "₹1,250.50"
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

const SELECT_REQUEST = `
  SELECT r.*, to_char(r.expense_date, 'YYYY-MM-DD') AS expense_date_text,
         cu.name AS created_by_name, du.name AS decided_by_name
  FROM requests r
  JOIN users cu ON cu.id = r.created_by
  LEFT JOIN users du ON du.id = r.decided_by`;

function mapRow(row: any): SpendRequest {
  const paise = toPaise(row.amount_paise);
  return {
    id: row.id,
    title: row.title,
    vendor: row.vendor,
    amount_paise: paise,
    amount: paiseToRupeeString(paise),
    amount_display: formatINR(paise),
    currency: "INR",
    expense_date: row.expense_date_text,
    category: row.category,
    note: row.note,
    status: row.status,
    source: row.source,
    created_by: { id: row.created_by, name: row.created_by_name },
    decided_by: row.decided_by ? { id: row.decided_by, name: row.decided_by_name } : null,
    decided_at: row.decided_at ? new Date(row.decided_at).toISOString() : null,
    decision_reason: row.decision_reason,
    created_at: new Date(row.created_at).toISOString(),
    updated_at: new Date(row.updated_at).toISOString(),
  };
}

/** Employees only ever see their own requests; managers see everyone's. */
function canView(actor: Actor, createdBy: number): boolean {
  return actor.role === "manager" || actor.id === createdBy;
}

export async function listRequests(
  actor: Actor,
  opts: { status?: Status; limit?: number } = {},
): Promise<SpendRequest[]> {
  const where: string[] = [];
  const params: unknown[] = [];
  if (actor.role !== "manager") {
    params.push(actor.id);
    where.push(`r.created_by = $${params.length}`);
  }
  if (opts.status) {
    params.push(opts.status);
    where.push(`r.status = $${params.length}`);
  }
  params.push(Math.min(Math.max(opts.limit ?? 200, 1), 500));
  const sql = `${SELECT_REQUEST}
    ${where.length ? `WHERE ${where.join(" AND ")}` : ""}
    ORDER BY r.created_at DESC, r.id DESC
    LIMIT $${params.length}`;
  const { rows } = await pool.query(sql, params);
  return rows.map(mapRow);
}

async function fetchRequest(db: pg.Pool | pg.PoolClient, id: number, lock = false): Promise<SpendRequest | null> {
  // FOR UPDATE OF r: lock only the request row, not the joined users.
  const { rows } = await db.query(`${SELECT_REQUEST} WHERE r.id = $1 ${lock ? "FOR UPDATE OF r" : ""}`, [id]);
  return rows[0] ? mapRow(rows[0]) : null;
}

export async function getRequest(actor: Actor, id: number): Promise<SpendRequest> {
  const request = await fetchRequest(pool, id);
  // Hide existence of other people's requests from employees.
  if (!request || !canView(actor, request.created_by.id)) throw notFound("Request not found");
  return request;
}

export async function createRequest(actor: Actor, input: CreateRequestInput, source: Source): Promise<SpendRequest> {
  return withTransaction(async (client) => {
    const { rows } = await client.query(
      `INSERT INTO requests (title, vendor, amount_paise, currency, expense_date, category, note, source, created_by)
       VALUES ($1, $2, $3, 'INR', $4, $5, $6, $7, $8) RETURNING id`,
      [input.title, input.vendor, input.amount, input.expense_date, input.category, input.note || null, source, actor.id],
    );
    const id: number = rows[0].id;
    const created = (await fetchRequest(client, id))!;
    await recordAudit(client, {
      requestId: id,
      actorId: actor.id,
      source,
      action: "created",
      changes: {
        title: created.title,
        vendor: created.vendor,
        amount: created.amount,
        expense_date: created.expense_date,
        category: created.category,
        note: created.note,
      },
    });
    return created;
  });
}

const EDITABLE: Array<keyof UpdateRequestInput> = ["title", "vendor", "amount", "expense_date", "category", "note"];
const COLUMN: Record<string, string> = { amount: "amount_paise" };

export async function updateRequest(
  actor: Actor,
  id: number,
  input: UpdateRequestInput,
  source: Source,
): Promise<SpendRequest> {
  return withTransaction(async (client) => {
    const current = await fetchRequest(client, id, true);
    if (!current || !canView(actor, current.created_by.id)) throw notFound("Request not found");
    if (current.status !== "pending") {
      throw conflict(`This request is already ${current.status} and can no longer be edited`);
    }

    const sets: string[] = [];
    const params: unknown[] = [];
    const changes: Record<string, { from: unknown; to: unknown }> = {};

    for (const field of EDITABLE) {
      const next = input[field];
      if (next === undefined) continue;
      const before = field === "amount" ? current.amount_paise : (current as any)[field];
      const after = field === "note" ? (next as string | null) || null : next;
      if (before === after) continue;
      params.push(after);
      sets.push(`${COLUMN[field] ?? field} = $${params.length}`);
      changes[field] =
        field === "amount"
          ? { from: paiseToRupeeString(before as number), to: paiseToRupeeString(after as number) }
          : { from: before, to: after };
    }

    if (sets.length === 0) return current; // nothing actually changed

    params.push(id);
    await client.query(
      `UPDATE requests SET ${sets.join(", ")}, updated_at = now() WHERE id = $${params.length}`,
      params,
    );
    await recordAudit(client, { requestId: id, actorId: actor.id, source, action: "updated", changes });
    return (await fetchRequest(client, id))!;
  });
}

export async function decideRequest(
  actor: Actor,
  id: number,
  decision: "approved" | "rejected",
  reason: string | undefined,
): Promise<SpendRequest> {
  if (actor.role !== "manager") throw forbidden("Only managers can approve or reject requests");

  return withTransaction(async (client) => {
    const current = await fetchRequest(client, id, true);
    if (!current) throw notFound("Request not found");
    if (current.created_by.id === actor.id) {
      throw forbidden("You cannot approve or reject your own request");
    }
    if (current.status !== "pending") {
      throw conflict(`This request is already ${current.status}`);
    }
    await client.query(
      `UPDATE requests
         SET status = $1, decided_by = $2, decided_at = now(), decision_reason = $3, updated_at = now()
       WHERE id = $4 AND status = 'pending'`,
      [decision, actor.id, reason || null, id],
    );
    await recordAudit(client, {
      requestId: id,
      actorId: actor.id,
      source: "dashboard",
      action: decision,
      changes: reason ? { reason } : null,
    });
    return (await fetchRequest(client, id))!;
  });
}
