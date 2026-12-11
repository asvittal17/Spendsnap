-- SpendSnap schema. Safe to run on every start (idempotent).
-- All money is stored as whole paise (BIGINT) to avoid floating-point errors.

CREATE TABLE IF NOT EXISTS users (
  id            SERIAL PRIMARY KEY,
  email         TEXT NOT NULL UNIQUE,
  name          TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  role          TEXT NOT NULL CHECK (role IN ('employee', 'manager')),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS requests (
  id              SERIAL PRIMARY KEY,
  title           TEXT NOT NULL,
  vendor          TEXT NOT NULL,
  amount_paise    BIGINT NOT NULL CHECK (amount_paise > 0),
  currency        CHAR(3) NOT NULL DEFAULT 'INR' CHECK (currency = 'INR'),
  expense_date    DATE NOT NULL,
  category        TEXT NOT NULL CHECK (category IN (
                    'travel', 'meals', 'lodging', 'software', 'office_supplies',
                    'equipment', 'marketing', 'training', 'other')),
  note            TEXT,
  status          TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  source          TEXT NOT NULL CHECK (source IN ('claude', 'dashboard')),
  created_by      INTEGER NOT NULL REFERENCES users(id),
  decided_by      INTEGER REFERENCES users(id),
  decided_at      TIMESTAMPTZ,
  decision_reason TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_requests_status     ON requests(status);
CREATE INDEX IF NOT EXISTS idx_requests_created_by ON requests(created_by);
CREATE INDEX IF NOT EXISTS idx_requests_date       ON requests(expense_date);

CREATE TABLE IF NOT EXISTS budgets (
  category            TEXT PRIMARY KEY,
  monthly_limit_paise BIGINT NOT NULL CHECK (monthly_limit_paise >= 0)
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id         SERIAL PRIMARY KEY,
  request_id INTEGER NOT NULL REFERENCES requests(id) ON DELETE CASCADE,
  actor_id   INTEGER NOT NULL REFERENCES users(id),
  source     TEXT NOT NULL CHECK (source IN ('claude', 'dashboard')),
  action     TEXT NOT NULL CHECK (action IN ('created', 'updated', 'approved', 'rejected')),
  changes    JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_audit_request ON audit_logs(request_id);

-- One active MCP token per user. Only a SHA-256 hash is stored.
CREATE TABLE IF NOT EXISTS mcp_tokens (
  user_id      INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  token_hash   TEXT NOT NULL UNIQUE,
  token_hint   TEXT NOT NULL,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_used_at TIMESTAMPTZ
);
