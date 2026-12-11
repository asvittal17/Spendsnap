import bcrypt from "bcryptjs";
import { pathToFileURL } from "node:url";
import { todayInIndia, type Category, type Status } from "../lib/domain.js";
import { migrate, pool, withTransaction } from "./pool.js";

/**
 * Demo data so the dashboard isn't empty for reviewers.
 * Runs automatically on first start (only when there are no users).
 * `npm run db:seed -- --reset` wipes everything and re-seeds (local dev only).
 */

export const DEMO_USERS = [
  { email: "employee@spendsnap.app", name: "Arjun Mehta", role: "employee", password: "Employee@123" },
  { email: "manager@spendsnap.app", name: "Kavya Rao", role: "manager", password: "Manager@123" },
  { email: "priya@spendsnap.app", name: "Priya Nair", role: "employee", password: "Employee@123" },
] as const;

const BUDGETS: Record<Category, number> = {
  travel: 60_000_00,
  meals: 15_000_00,
  lodging: 40_000_00,
  software: 25_000_00,
  office_supplies: 8_000_00,
  equipment: 50_000_00,
  marketing: 30_000_00,
  training: 20_000_00,
  other: 10_000_00,
};

type SeedRequest = {
  by: string;
  title: string;
  vendor: string;
  paise: number;
  daysAgo: number;
  category: Category;
  status: Status;
  note?: string;
  reason?: string;
};

const REQUESTS: SeedRequest[] = [
  { by: "employee", title: "Flight to Bengaluru for client demo", vendor: "IndiGo", paise: 6_842_00, daysAgo: 1, category: "travel", status: "pending", note: "Acme Corp onboarding visit" },
  { by: "priya", title: "Figma annual seat", vendor: "Figma", paise: 12_150_00, daysAgo: 2, category: "software", status: "pending" },
  { by: "employee", title: "Team lunch after sprint demo", vendor: "Truffles", paise: 3_420_50, daysAgo: 3, category: "meals", status: "approved" },
  { by: "priya", title: "Hotel stay – Hyderabad offsite", vendor: "Taj Krishna", paise: 18_900_00, daysAgo: 5, category: "lodging", status: "approved" },
  { by: "employee", title: "Wireless keyboard and mouse", vendor: "Amazon", paise: 2_499_00, daysAgo: 6, category: "equipment", status: "approved" },
  { by: "priya", title: "LinkedIn sponsored post", vendor: "LinkedIn", paise: 9_500_00, daysAgo: 7, category: "marketing", status: "pending" },
  { by: "employee", title: "Cab to airport", vendor: "Uber", paise: 845_75, daysAgo: 8, category: "travel", status: "approved" },
  { by: "priya", title: "Personal Netflix subscription", vendor: "Netflix", paise: 649_00, daysAgo: 9, category: "other", status: "rejected", reason: "Personal expense, not reimbursable" },
  { by: "employee", title: "Printer paper and pens", vendor: "Staples", paise: 1_180_00, daysAgo: 12, category: "office_supplies", status: "approved" },
  { by: "priya", title: "AWS certification exam", vendor: "Amazon Web Services", paise: 11_200_00, daysAgo: 35, category: "training", status: "approved" },
  { by: "employee", title: "Client dinner", vendor: "Barbeque Nation", paise: 4_560_00, daysAgo: 38, category: "meals", status: "approved" },
];

function dateDaysAgo(days: number): string {
  const d = new Date(`${todayInIndia()}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - days);
  return d.toISOString().slice(0, 10);
}

export async function seedIfEmpty(): Promise<boolean> {
  const { rows } = await pool.query(`SELECT COUNT(*)::int AS n FROM users`);
  if (rows[0].n > 0) return false;

  await withTransaction(async (client) => {
    const ids: Record<string, number> = {};
    for (const u of DEMO_USERS) {
      const hash = await bcrypt.hash(u.password, 10);
      const r = await client.query(
        `INSERT INTO users (email, name, password_hash, role) VALUES ($1, $2, $3, $4) RETURNING id`,
        [u.email, u.name, hash, u.role],
      );
      ids[u.email.split("@")[0]] = r.rows[0].id;
    }
    const managerId = ids.manager;

    for (const [category, limit] of Object.entries(BUDGETS)) {
      await client.query(
        `INSERT INTO budgets (category, monthly_limit_paise) VALUES ($1, $2) ON CONFLICT (category) DO NOTHING`,
        [category, limit],
      );
    }

    for (const r of REQUESTS) {
      const by = ids[r.by];
      const date = dateDaysAgo(r.daysAgo);
      const created = `${date}T10:00:00+05:30`;
      const decided = r.status !== "pending";
      const inserted = await client.query(
        `INSERT INTO requests (title, vendor, amount_paise, expense_date, category, note, status, source,
                               created_by, decided_by, decided_at, decision_reason, created_at, updated_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,'dashboard',$8,$9,$10,$11,$12,$12) RETURNING id`,
        [r.title, r.vendor, r.paise, date, r.category, r.note ?? null, r.status, by,
         decided ? managerId : null, decided ? created : null, r.reason ?? null, created],
      );
      const id = inserted.rows[0].id;
      await client.query(
        `INSERT INTO audit_logs (request_id, actor_id, source, action, created_at) VALUES ($1,$2,'dashboard','created',$3)`,
        [id, by, created],
      );
      if (decided) {
        await client.query(
          `INSERT INTO audit_logs (request_id, actor_id, source, action, changes, created_at)
           VALUES ($1,$2,'dashboard',$3,$4,$5)`,
          [id, managerId, r.status, r.reason ? JSON.stringify({ reason: r.reason }) : null, created],
        );
      }
    }
  });

  console.log("Seeded demo users, budgets and requests.");
  return true;
}

async function resetAndSeed() {
  await pool.query(`DROP TABLE IF EXISTS mcp_tokens, audit_logs, requests, budgets, users CASCADE`);
  await migrate();
  await seedIfEmpty();
}

// CLI: `npm run db:seed` (seed if empty) or `npm run db:seed -- --reset`
if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const run = process.argv.includes("--reset") ? resetAndSeed() : migrate().then(seedIfEmpty);
  run
    .then(() => pool.end())
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
}
