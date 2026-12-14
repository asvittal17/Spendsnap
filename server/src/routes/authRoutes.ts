import { Router, type Response } from "express";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import { config } from "../config.js";
import type { Actor } from "../lib/domain.js";
import { conflict, unauthorized } from "../lib/errors.js";
import { requireSession } from "../middleware/auth.js";
import { createUser, issueSession, verifyLogin } from "../services/authService.js";

export const authRoutes = Router();

const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 20, standardHeaders: true, legacyHeaders: false });

const loginSchema = z.object({ email: z.string().email(), password: z.string().min(1).max(200) });

const registerSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters").max(80),
  email: z.string().trim().email("Enter a valid email address").max(200),
  password: z.string().min(8, "Password must be at least 8 characters").max(200),
  role: z.enum(["employee", "manager"]),
});

function startSession(res: Response, actor: Actor) {
  res.cookie(config.sessionCookie, issueSession(actor), {
    httpOnly: true,
    secure: config.isProduction,
    sameSite: "lax",
    maxAge: config.sessionTtlHours * 60 * 60 * 1000,
    path: "/",
  });
}

authRoutes.post("/login", authLimiter, async (req, res, next) => {
  try {
    const { email, password } = loginSchema.parse(req.body);
    const actor = await verifyLogin(email, password);
    if (!actor) throw unauthorized("Wrong email or password");
    startSession(res, actor);
    res.json({ user: actor });
  } catch (err) {
    next(err);
  }
});

authRoutes.post("/register", authLimiter, async (req, res, next) => {
  try {
    const input = registerSchema.parse(req.body);
    const actor = await createUser(input);
    if (!actor) throw conflict("An account with this email already exists. Sign in instead.");
    startSession(res, actor);
    res.status(201).json({ user: actor });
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
