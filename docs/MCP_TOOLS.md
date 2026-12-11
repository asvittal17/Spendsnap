# MCP tools

Endpoint: `POST https://<your-app>/mcp/<token>` (Streamable HTTP, stateless, JSON responses).

Claude acts **as the user who owns the token**, with that user's permissions. There is deliberately
**no approve or reject tool**: every money decision is made by a human manager in the dashboard.

| Tool | What it does | Notes |
|---|---|---|
| `create_request` | Submit a new expense request | Starts as `pending`. Returns the request and a dashboard link. |
| `list_requests` | List requests, newest first | Employees see only their own. Optional `status`, `limit` (≤ 50). Read-only. |
| `update_request` | Edit fields on a request | **Pending only**; approved/rejected are locked. Only changed fields are needed. Every change is logged. |
| `get_spend_summary` | Monthly totals | Spent = approved; pending = pending; rejected never counted. Managers also get budgets. Read-only. |

## Inputs

`create_request`

| Field | Type | Rules |
|---|---|---|
| `title` | string | 1–120 characters |
| `vendor` | string | 1–120 characters |
| `amount` | number | INR, > 0, max 2 decimals, ≤ ₹1,00,00,000 |
| `expense_date` | string | `YYYY-MM-DD`, not in the future (India time) |
| `category` | enum | `travel`, `meals`, `lodging`, `software`, `office_supplies`, `equipment`, `marketing`, `training`, `other` |
| `note` | string? | ≤ 1000 characters |

`update_request`: `id` plus any of the fields above.
`get_spend_summary`: optional `month` as `YYYY-MM`.

Validation errors come back as tool errors with a readable message (for example
*"amount: Amount must be a positive number with at most 2 decimal places"*), so Claude can correct itself
or ask the user.

## Security

- Token format `ssk_<43 random chars>` (256 bits). Only its SHA-256 hash is stored.
- It's checked on every call, and the user's role is loaded fresh each time.
- The `/mcp/<token>` path is redacted in access and error logs.
- Shown to the user once; can be regenerated (old link dies instantly) or revoked.
- Rate-limited to 120 calls per minute per IP.
- Completely separate from the dashboard's cookie session.

**Why a URL token and not a header?** Claude's custom-connector dialog takes a URL and optional OAuth; it
has no field for custom headers. OAuth 2.1 is the planned next step.

## Test without Claude

```bash
curl -s -X POST "https://<your-app>/mcp/<token>" \
  -H "Content-Type: application/json" \
  -H "Accept: application/json, text/event-stream" \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'
```

You can also use the MCP Inspector: `npx @modelcontextprotocol/inspector`, transport
"Streamable HTTP", URL = your connector link.
