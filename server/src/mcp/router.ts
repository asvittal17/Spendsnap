import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import express, { Router, type Request, type Response } from "express";
import { rateLimit } from "express-rate-limit";
import { logError } from "../lib/logger.js";
import { actorFromMcpToken } from "../services/authService.js";
import { buildMcpServer } from "./tools.js";

/**
 * MCP endpoint: POST /mcp/<token>
 *
 * Claude's "custom connector" screen only accepts a URL, so the per-user token is part of the path.
 * - The token is validated on EVERY request (hash lookup in the DB).
 * - It is redacted from all logs (see lib/logger.ts).
 * - It is never sent to the browser except once, right after the user generates it.
 * - Users can rotate or revoke it from the "Connect Claude" page.
 * Stateless mode: a fresh MCP server per request, so nothing is kept in memory between calls.
 */
export const mcpRouter = Router();

mcpRouter.use(
  rateLimit({
    windowMs: 60 * 1000,
    limit: 120,
    standardHeaders: true,
    legacyHeaders: false,
  }),
);
mcpRouter.use(express.json({ limit: "1mb" }));

const rpcError = (res: Response, status: number, message: string) =>
  res.status(status).json({ jsonrpc: "2.0", error: { code: -32000, message }, id: null });

mcpRouter.post("/:token", async (req: Request, res: Response) => {
  try {
    const actor = await actorFromMcpToken(req.params.token);
    if (!actor) return rpcError(res, 401, "Invalid or revoked SpendSnap token. Generate a new link in SpendSnap → Connect Claude.");

    const server = buildMcpServer(actor);
    const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
    res.on("close", () => {
      void transport.close();
      void server.close();
    });
    await server.connect(transport);
    await transport.handleRequest(req, res, req.body);
  } catch (err) {
    logError("mcp", err);
    if (!res.headersSent) rpcError(res, 500, "Internal server error");
  }
});

// Stateless server: no SSE stream or session teardown.
mcpRouter.get("/:token", (_req, res) => rpcError(res, 405, "Method not allowed"));
mcpRouter.delete("/:token", (_req, res) => rpcError(res, 405, "Method not allowed"));
