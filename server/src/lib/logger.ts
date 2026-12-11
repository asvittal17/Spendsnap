import type { NextFunction, Request, Response } from "express";

/**
 * Removes secrets from anything that might be logged.
 * The MCP token lives in the URL path (/mcp/<token>), so it must never reach logs.
 */
export function redact(text: string): string {
  return text
    .replace(/\/mcp\/[^/?#\s]+/g, "/mcp/[redacted]")
    .replace(/ssk_[A-Za-z0-9_-]+/g, "ssk_[redacted]");
}

/** Minimal access log: method, redacted path, status, duration. Never logs bodies or cookies. */
export function requestLogger(req: Request, res: Response, next: NextFunction): void {
  const started = Date.now();
  res.on("finish", () => {
    const path = redact(req.originalUrl.split("?")[0]);
    console.log(`${req.method} ${path} ${res.statusCode} ${Date.now() - started}ms`);
  });
  next();
}

export function logError(context: string, err: unknown): void {
  const message = err instanceof Error ? `${err.message}\n${err.stack ?? ""}` : String(err);
  console.error(`[${context}] ${redact(message)}`);
}
