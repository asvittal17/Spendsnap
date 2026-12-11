import { Router } from "express";
import { config } from "../config.js";
import { requireSession } from "../middleware/auth.js";
import { getMcpTokenInfo, revokeMcpToken, rotateMcpToken } from "../services/authService.js";

/** Lets a signed-in user create, rotate or revoke their own Claude connection token. */
export const mcpTokenRoutes = Router();
mcpTokenRoutes.use(requireSession);

mcpTokenRoutes.get("/mcp-token", async (req, res, next) => {
  try {
    res.json({ token: await getMcpTokenInfo(req.actor!.id), mcp_base_url: `${config.appUrl}/mcp/` });
  } catch (err) {
    next(err);
  }
});

/** Returns the plain token exactly once. It is never stored or logged. */
mcpTokenRoutes.post("/mcp-token", async (req, res, next) => {
  try {
    const token = await rotateMcpToken(req.actor!.id);
    res.set("Cache-Control", "no-store");
    res.status(201).json({ mcp_url: `${config.appUrl}/mcp/${token}`, token: await getMcpTokenInfo(req.actor!.id) });
  } catch (err) {
    next(err);
  }
});

mcpTokenRoutes.delete("/mcp-token", async (req, res, next) => {
  try {
    await revokeMcpToken(req.actor!.id);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});
