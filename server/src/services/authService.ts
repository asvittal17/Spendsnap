import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { createHash, randomBytes } from "node:crypto";
import { config } from "../config.js";
import { pool } from "../db/pool.js";
import type { Actor } from "../lib/domain.js";

// ---------- Dashboard sessions (email + password -> JWT cookie) ----------

const DUMMY_HASH = bcrypt.hashSync("not-a-real-password", 10);

export async function verifyLogin(email: string, password: string): Promise<Actor | null> {
  const { rows } = await pool.query(
    `SELECT id, name, email, role, password_hash FROM users WHERE lower(email) = lower($1)`,
    [email.trim()],
  );
  const user = rows[0];
  // Always run bcrypt so response time doesn't reveal whether the email exists.
  const hash = user?.password_hash ?? DUMMY_HASH;
  const ok = await bcrypt.compare(password, hash);
  if (!user || !ok) return null;
  return { id: user.id, name: user.name, email: user.email, role: user.role };
}

/** Creates a dashboard account. Returns null if the email is already registered. */
export async function createUser(input: {
  name: string;
  email: string;
  password: string;
  role: Actor["role"];
}): Promise<Actor | null> {
  const hash = await bcrypt.hash(input.password, 10);
  const { rows } = await pool.query(
    `INSERT INTO users (email, name, password_hash, role)
     VALUES (lower($1), $2, $3, $4)
     ON CONFLICT (email) DO NOTHING
     RETURNING id, name, email, role`,
    [input.email.trim(), input.name.trim(), hash, input.role],
  );
  return rows[0] ?? null;
}

export function issueSession(actor: Actor): string {
  return jwt.sign({ sub: String(actor.id), kind: "session" }, config.jwtSecret, {
    expiresIn: `${config.sessionTtlHours}h`,
  });
}

export async function actorFromSession(token: string): Promise<Actor | null> {
  try {
    const payload = jwt.verify(token, config.jwtSecret) as jwt.JwtPayload;
    if (payload.kind !== "session" || !payload.sub) return null;
    return await getActor(Number(payload.sub));
  } catch {
    return null;
  }
}

export async function getActor(id: number): Promise<Actor | null> {
  const { rows } = await pool.query(`SELECT id, name, email, role FROM users WHERE id = $1`, [id]);
  return rows[0] ?? null;
}

// ---------- MCP tokens (separate from dashboard login) ----------

const TOKEN_PREFIX = "ssk_";
const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

/** Creates (or replaces) the user's MCP token. The plain token is returned ONCE and never stored. */
export async function rotateMcpToken(userId: number): Promise<string> {
  const token = TOKEN_PREFIX + randomBytes(32).toString("base64url");
  await pool.query(
    `INSERT INTO mcp_tokens (user_id, token_hash, token_hint)
     VALUES ($1, $2, $3)
     ON CONFLICT (user_id) DO UPDATE
       SET token_hash = EXCLUDED.token_hash, token_hint = EXCLUDED.token_hint,
           created_at = now(), last_used_at = NULL`,
    [userId, hashToken(token), token.slice(-4)],
  );
  return token;
}

export async function revokeMcpToken(userId: number): Promise<void> {
  await pool.query(`DELETE FROM mcp_tokens WHERE user_id = $1`, [userId]);
}

export async function getMcpTokenInfo(userId: number) {
  const { rows } = await pool.query(
    `SELECT token_hint, created_at, last_used_at FROM mcp_tokens WHERE user_id = $1`,
    [userId],
  );
  const r = rows[0];
  if (!r) return null;
  return {
    hint: `ssk_…${r.token_hint}`,
    created_at: new Date(r.created_at).toISOString(),
    last_used_at: r.last_used_at ? new Date(r.last_used_at).toISOString() : null,
  };
}

/** Validates an MCP token on every request. Returns the user Claude acts as. */
export async function actorFromMcpToken(token: string): Promise<Actor | null> {
  if (!token.startsWith(TOKEN_PREFIX) || token.length < 20 || token.length > 100) return null;
  const { rows } = await pool.query(
    `UPDATE mcp_tokens SET last_used_at = now()
      WHERE token_hash = $1
      RETURNING user_id`,
    [hashToken(token)],
  );
  if (!rows[0]) return null;
  return getActor(rows[0].user_id);
}
