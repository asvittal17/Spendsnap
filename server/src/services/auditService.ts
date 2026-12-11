import type pg from "pg";
import { pool } from "../db/pool.js";
import type { Source } from "../lib/domain.js";

export type AuditAction = "created" | "updated" | "approved" | "rejected";

export async function recordAudit(
  client: pg.PoolClient,
  entry: { requestId: number; actorId: number; source: Source; action: AuditAction; changes: unknown },
): Promise<void> {
  await client.query(
    `INSERT INTO audit_logs (request_id, actor_id, source, action, changes) VALUES ($1, $2, $3, $4, $5)`,
    [entry.requestId, entry.actorId, entry.source, entry.action, entry.changes ? JSON.stringify(entry.changes) : null],
  );
}

export interface AuditEntry {
  id: number;
  action: AuditAction;
  source: Source;
  actor: { id: number; name: string; role: string };
  changes: Record<string, unknown> | null;
  created_at: string;
}

/** Caller must already have checked the actor may view this request. */
export async function listAudit(requestId: number): Promise<AuditEntry[]> {
  const { rows } = await pool.query(
    `SELECT a.*, u.name AS actor_name, u.role AS actor_role
       FROM audit_logs a JOIN users u ON u.id = a.actor_id
      WHERE a.request_id = $1
      ORDER BY a.created_at ASC, a.id ASC`,
    [requestId],
  );
  return rows.map((r) => ({
    id: r.id,
    action: r.action,
    source: r.source,
    actor: { id: r.actor_id, name: r.actor_name, role: r.actor_role },
    changes: r.changes,
    created_at: new Date(r.created_at).toISOString(),
  }));
}
