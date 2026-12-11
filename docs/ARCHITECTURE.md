# Architecture

```
┌──────────────────────┐
│ Claude               │  Reads the receipt, writes the request.
│ (customer's plan)    │  Pays for all AI. Nothing AI runs in SpendSnap.
└─────────┬────────────┘
          │ MCP over HTTPS   POST /mcp/<token>
┌─────────▼────────────┐        ┌──────────────────────┐
│ MCP layer            │        │ React dashboard      │
│ server/src/mcp       │        │ client/              │
│ token auth, 4 tools  │        │ cookie session auth  │
└─────────┬────────────┘        └─────────┬────────────┘
          │  same service functions       │ /api/*
┌─────────▼───────────────────────────────▼────────────┐
│ Express service layer   server/src/services          │
│ roles · validation · paise math · locking · audit    │
└─────────┬────────────────────────────────────────────┘
          │
┌─────────▼────────────┐
│ PostgreSQL           │  users · requests · budgets · audit_logs · mcp_tokens
└──────────────────────┘
```

Both entry points call **the same service functions**, so rules can't drift between Claude and the
dashboard. Everything runs as **one Node process**: the built React app is served by Express, which
means one URL and one deployment.

## Request lifecycle

```
          create (Claude or dashboard)
                    │
                    ▼
               ┌─────────┐   edit (owner or manager) — logged with before → after
               │ pending │◄──────┐
               └────┬────┘───────┘
       manager      │      manager (reason required in UI)
       approves     │      rejects
          ┌─────────┴─────────┐
          ▼                   ▼
     ┌──────────┐       ┌──────────┐
     │ approved │       │ rejected │      both are final and locked
     └──────────┘       └──────────┘
   counts as spend     never counts
```

## Rules enforced on the server

| Rule | Where |
|---|---|
| Employees see and edit only their own requests (others' return 404) | `requestService.canView` |
| Only managers approve or reject; never their own request | `decideRequest` + `requireRole` |
| Only `pending` requests can be edited or decided | `updateRequest` / `decideRequest`, with the row locked `FOR UPDATE` |
| Amounts are integer paise, > 0, ≤ ₹1 crore, max 2 decimals | `lib/money.ts`, DB `CHECK` |
| Date not in the future (India time) | `lib/domain.ts` |
| INR only; fixed category list | zod + DB `CHECK` |
| Totals computed in SQL in one place | `summaryService.ts` |
| Every change audited with its source (claude / dashboard) | `auditService.ts`, written in the same transaction |

## Data model

- **users**: id, email, name, password_hash (bcrypt), role (`employee` / `manager`)
- **requests**: title, vendor, amount_paise (BIGINT), currency, expense_date, category, note, status,
  source, created_by, decided_by, decided_at, decision_reason, timestamps
- **budgets**: category → monthly_limit_paise
- **audit_logs**: request_id, actor_id, source, action, changes (JSONB), created_at
- **mcp_tokens**: user_id (one per user), token_hash, token_hint (last 4), created_at, last_used_at

## Cost to run

| Item | Cost |
|---|---|
| AI | ₹0: runs on the customer's Claude plan |
| Hosting (Render) | Free tier for the demo; about $7/month for an always-on instance |
| Database (Neon) | Free tier; about $19/month when it grows |

At around 50 paying teams this works out to a few rupees of infrastructure per customer per month.
