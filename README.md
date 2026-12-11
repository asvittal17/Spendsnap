# SpendSnap

**Snap a receipt in Claude. Approve it in SpendSnap.**

Employees send a receipt photo (or a plain sentence) to their own Claude. Claude reads it and files an
expense request in SpendSnap through MCP. Managers review, edit, approve or reject it in a live dashboard,
and spend is tracked against monthly budgets.

> **No AI inside the app.** There are no OpenAI, Anthropic or other AI keys anywhere in this codebase.
> Claude does the reading and writing on the customer's own Claude plan; SpendSnap only stores, edits,
> routes approvals and keeps everything live. The only running cost is hosting.

```
Claude ──MCP──► /mcp/<token> ─┐
                              ├─► Express API (rules, roles, audit) ─► PostgreSQL
React dashboard ──► /api ─────┘
```

---

## Features

| | |
|---|---|
| **Claude → app** | 4 MCP tools: `create_request`, `list_requests`, `update_request`, `get_spend_summary` |
| **Human in control** | Claude can never approve. Only a manager can, in the dashboard. Managers can't approve their own requests. |
| **Roles** | Employee: create, view and edit **own pending** requests. Manager: see everyone, edit, approve, reject. Enforced in the API, not just the UI. |
| **Money accuracy** | Amounts stored as integer **paise**. Total spent = approved only; pending = pending only; rejected never counted. Approved/rejected requests are locked. |
| **Audit trail** | Every create, edit (with before → after) and decision is logged, with whether it came from Claude or the dashboard. |
| **Live dashboard** | Auto-refreshes every 4s; requests that arrive from Claude are highlighted. |
| **Secure MCP** | Per-user token, stored only as a SHA-256 hash, checked on every call, redacted from logs, rotatable or revocable from the UI. Separate from dashboard login. |

## Demo accounts

| Role | Email | Password |
|---|---|---|
| Employee | `employee@spendsnap.app` | `Employee@123` |
| Manager | `manager@spendsnap.app` | `Manager@123` |
| Employee 2 | `priya@spendsnap.app` | `Employee@123` |

Demo data is seeded automatically the first time the app starts on an empty database.

---

## Project structure

```
SpendSnap/
├── client/                     React + TypeScript + Tailwind dashboard
│   └── src/
│       ├── components/         Layout, tables, form, badges, summary cards, audit timeline
│       ├── context/            Auth (session) context
│       ├── hooks/              usePolling (live refresh)
│       ├── lib/                API client, types, formatting
│       └── pages/              Login, Dashboard, Request detail, New request, Connect Claude
├── server/                     Node.js + Express + TypeScript
│   └── src/
│       ├── db/                 schema.sql, pool + migrations, demo seed
│       ├── lib/                money (paise), validation (zod), errors, redacting logger
│       ├── mcp/                MCP endpoint (router.ts) and tool definitions (tools.ts)
│       ├── middleware/         Session auth, role checks, error handler
│       ├── routes/             /api/auth, /api/requests, /api/summary, /api/mcp-token
│       └── services/           Business rules: requests, summary, audit, auth/tokens
├── docs/                       Architecture, deployment and MCP tool reference
├── docker-compose.yml          Optional local Postgres
├── render.yaml                 One-click Render deployment
└── package.json                Root scripts (setup / dev / build / start)
```

---

## Run locally

**Needs:** Node.js 20+ and a Postgres database (either `docker compose up -d`, or a free
[Neon](https://neon.tech) database).

```bash
npm run setup                      # install root, server and client dependencies
cp server/.env.example server/.env # then set DATABASE_URL (and JWT_SECRET)
npm run dev                        # API on :4000, dashboard on http://localhost:5173
```

Tables are created and demo data is seeded automatically on start. To wipe and re-seed:
`npm run db:reset`.

To try MCP locally you need a public URL, because Claude connects from Anthropic's cloud, not from your PC.
The easiest way is to deploy (below). Alternatively, run `npx cloudflared tunnel --url http://localhost:4000`
and set `APP_URL` to the tunnel URL.

## Deploy (about 10 minutes)

See **[docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)**. Short version:

1. Create a free Postgres database on Neon and copy its connection string.
2. Push this folder to GitHub.
3. On Render: **New → Blueprint** → pick the repo → paste `DATABASE_URL` → deploy.

## Connect Claude

1. Sign in to SpendSnap → **Connect Claude** → **Generate connector link** → copy it (shown once).
2. In Claude: **Customize → Connectors → + Add → Custom → Web**, name it `SpendSnap`, paste the link, **Continue**, **Add**.
3. In a chat, make sure SpendSnap is switched on in the **+ → Connectors** menu, then try:
   - *[attach a receipt]* "Submit this as an expense for the Acme client visit."
   - "What expenses do I have pending?"
   - "Change the amount on request #12 to ₹2,450."
   - "How much have I spent this month?"

Tool reference: **[docs/MCP_TOOLS.md](docs/MCP_TOOLS.md)** · Design: **[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)**
