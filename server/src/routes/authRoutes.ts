import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import { config } from "../config.js";
import { unauthorized } from "../lib/errors.js";
import { requireSession } from "../middleware/auth.js";
import { issueSession, verifyLogin } from "../services/authService.js";

export const authRoutes = Router();

const loginLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 20, standardHeaders: true, legacyHeaders: false });

const loginSchema = z.object({ email: z.string().email(), password: z.string().min(1).max(200) });

authRoutes.post("/login", loginLimiter, async (req, res, next) => {
  try {
    const { email, password } = loginSchema.parse(req.body);
    const actor = await verifyLogin(email, password);
    if (!actor) throw unauthorized("Wrong email or password");
    res.cookie(config.sessionCookie, issueSession(actor), {
      httpOnly: true,
      secure: config.isProduction,
      sameSite: "lax",
      maxAge: config.sessionTtlHours * 60 * 60 * 1000,
      path: "/",
    });
    res.json({ user: actor });
  } catch (err) {
    next(err);
  }
});

authRoutes.post("/logout", (_req, res) => {
  res.clearCookie(config.sessionCookie, { path: "/" });
  res.json({ ok: true });
});

authRoutes.get("/me", requireSession, (req, res) => {
  res.json({ user: req.actor });
});
