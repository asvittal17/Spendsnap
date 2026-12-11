import "dotenv/config";

const isProduction = process.env.NODE_ENV === "production";

function required(name: string, devFallback?: string): string {
  const value = process.env[name];
  if (value && value.trim() !== "") return value;
  if (!isProduction && devFallback !== undefined) return devFallback;
  throw new Error(`Missing required environment variable: ${name}`);
}

export const config = {
  isProduction,
  port: Number(process.env.PORT ?? 4000),
  databaseUrl: required("DATABASE_URL", "postgres://postgres:postgres@localhost:5432/spendsnap"),
  jwtSecret: required("JWT_SECRET", "dev-only-secret-change-me"),
  /** Public base URL of the app, used for links returned to Claude. */
  appUrl: (process.env.APP_URL ?? process.env.RENDER_EXTERNAL_URL ?? "http://localhost:5173").replace(/\/$/, ""),
  sessionCookie: "ss_session",
  sessionTtlHours: 12,
} as const;
