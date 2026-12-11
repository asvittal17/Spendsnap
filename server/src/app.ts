import cookieParser from "cookie-parser";
import express from "express";
import helmet from "helmet";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { requestLogger } from "./lib/logger.js";
import { mcpRouter } from "./mcp/router.js";
import { errorHandler } from "./middleware/errorHandler.js";
import { authRoutes } from "./routes/authRoutes.js";
import { mcpTokenRoutes } from "./routes/mcpTokenRoutes.js";
import { requestRoutes } from "./routes/requestRoutes.js";

export function createApp() {
  const app = express();
  app.set("trust proxy", 1); // behind Render / Railway proxy
  app.disable("x-powered-by");

  app.use(requestLogger);
  app.use(helmet({ contentSecurityPolicy: false }));

  // Claude -> MCP (token auth). Mounted before cookie/session middleware on purpose.
  app.use("/mcp", mcpRouter);

  // Dashboard -> REST API (cookie session auth)
  app.use("/api", express.json({ limit: "100kb" }), cookieParser());
  app.get("/api/health", (_req, res) => res.json({ ok: true }));
  app.use("/api/auth", authRoutes);
  app.use("/api", mcpTokenRoutes);
  app.use("/api", requestRoutes);
  app.use("/api", (_req, res) => res.status(404).json({ error: "Not found" }));

  // We use URL-token auth, not OAuth. Answer discovery probes with a clean 404
  // (otherwise the SPA fallback below would return HTML and confuse MCP clients).
  app.use("/.well-known", (_req, res) => res.status(404).json({ error: "Not found" }));

  // Serve the built React app in production (one URL for everything).
  const here = path.dirname(fileURLToPath(import.meta.url));
  const clientDist = path.resolve(here, "../../client/dist");
  if (existsSync(clientDist)) {
    app.use(express.static(clientDist, { index: false, maxAge: "1h" }));
    app.get("*", (_req, res) => res.sendFile(path.join(clientDist, "index.html")));
  }

  app.use(errorHandler);
  return app;
}
