import type { NextFunction, Request, Response } from "express";
import { config } from "../config.js";
import type { Actor, Role } from "../lib/domain.js";
import { forbidden, unauthorized } from "../lib/errors.js";
import { actorFromSession } from "../services/authService.js";

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      actor?: Actor;
    }
  }
}

/** Dashboard auth: reads the httpOnly session cookie. MCP uses its own token (see mcp/router.ts). */
export async function requireSession(req: Request, _res: Response, next: NextFunction) {
  try {
    const token = req.cookies?.[config.sessionCookie];
    const actor = token ? await actorFromSession(token) : null;
    if (!actor) return next(unauthorized());
    req.actor = actor;
    next();
  } catch (err) {
    next(err);
  }
}

export function requireRole(role: Role) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (req.actor?.role !== role) return next(forbidden(`Only ${role}s can do this`));
    next();
  };
}
