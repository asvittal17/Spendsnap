import { pool } from "../db/pool.js";
import { todayInIndia, type Actor } from "../lib/domain.js";
import { formatINR, toPaise } from "../lib/money.js";

/**
 * Financial rules (single source of truth — the dashboard and Claude both use this):
 *   Total spent    = SUM of APPROVED requests
 *   Pending amount = SUM of PENDING requests
 *   Rejected       = counted, never added to spend
 * Requests are bucketed into a month by their expense_date.
 * Employees see only their own numbers; managers see the whole team.
 */

const money = (paise: number) => ({ paise, display: formatINR(paise) });

export interface SpendSummary {
  month: string;
  scope: "mine" | "team";
  total_spent: ReturnType<typeof money>;
  pending_amount: ReturnType<typeof money>;
  counts: { approved: number; pending: number; rejected: number };
  by_category: Array<{
    category: string;
    spent: ReturnType<typeof money>;
    pending: ReturnType<typeof money>;
    budget: ReturnType<typeof money> | null;
    budget_used_percent: number | null;
  }>;
}

export async function getSummary(actor: Actor, month?: string): Promise<SpendSummary> {
  const m = month ?? todayInIndia().slice(0, 7);
  const start = `${m}-01`;
  const params: unknown[] = [start];
  let scopeSql = "";
  if (actor.role !== "manager") {
    params.push(actor.id);
    scopeSql = `AND created_by = $${params.length}`;
  }
  const range = `expense_date >= $1::date AND expense_date < ($1::date + INTERVAL '1 month')`;

  const totals = await pool.query(
    `SELECT
        COALESCE(SUM(amount_paise) FILTER (WHERE status = 'approved'), 0) AS spent,
        COALESCE(SUM(amount_paise) FILTER (WHERE status = 'pending'),  0) AS pending,
        COUNT(*) FILTER (WHERE status = 'approved') AS approved_count,
        COUNT(*) FILTER (WHERE status = 'pending')  AS pending_count,
        COUNT(*) FILTER (WHERE status = 'rejected') AS rejected_count
       FROM requests
      WHERE ${range} ${scopeSql}`,
    params,
  );

  const categories = await pool.query(
    `WITH spend AS (
        SELECT category,
               COALESCE(SUM(amount_paise) FILTER (WHERE status = 'approved'), 0) AS spent,
               COALESCE(SUM(amount_paise) FILTER (WHERE status = 'pending'),  0) AS pending
          FROM requests
         WHERE ${range} ${scopeSql}
         GROUP BY category)
     SELECT COALESCE(s.category, b.category) AS category,
            COALESCE(s.spent, 0) AS spent,
            COALESCE(s.pending, 0) AS pending,
            b.monthly_limit_paise AS budget
       FROM spend s FULL OUTER JOIN budgets b ON b.category = s.category
      ORDER BY COALESCE(s.spent, 0) DESC, category`,
    params,
  );

  const t = totals.rows[0];
  const showBudgets = actor.role === "manager"; // budgets are team-wide
  return {
    month: m,
    scope: actor.role === "manager" ? "team" : "mine",
    total_spent: money(toPaise(t.spent)),
    pending_amount: money(toPaise(t.pending)),
    counts: {
      approved: Number(t.approved_count),
      pending: Number(t.pending_count),
      rejected: Number(t.rejected_count),
    },
    by_category: categories.rows
      .filter((r) => showBudgets || toPaise(r.spent) > 0 || toPaise(r.pending) > 0)
      .map((r) => {
        const spent = toPaise(r.spent);
        const budget = showBudgets && r.budget !== null ? toPaise(r.budget) : null;
        return {
          category: r.category,
          spent: money(spent),
          pending: money(toPaise(r.pending)),
          budget: budget === null ? null : money(budget),
          budget_used_percent: budget ? Math.round((spent / budget) * 1000) / 10 : null,
        };
      }),
  };
}
