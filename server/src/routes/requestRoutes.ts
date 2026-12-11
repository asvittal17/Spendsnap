import { Router } from "express";
import { z } from "zod";
import { createRequestSchema, decisionSchema, monthSchema, STATUSES, updateRequestSchema } from "../lib/domain.js";
import { badRequest } from "../lib/errors.js";
import { requireRole, requireSession } from "../middleware/auth.js";
import { listAudit } from "../services/auditService.js";
import { createRequest, decideRequest, getRequest, listRequests, updateRequest } from "../services/requestService.js";
import { getSummary } from "../services/summaryService.js";

export const requestRoutes = Router();
requestRoutes.use(requireSession);

const idParam = (raw: string) => {
  const id = Number(raw);
  if (!Number.isInteger(id) || id <= 0) throw badRequest("Invalid request id");
  return id;
};

requestRoutes.get("/requests", async (req, res, next) => {
  try {
    const status = z.enum(STATUSES).optional().parse(req.query.status || undefined);
    res.json({ requests: await listRequests(req.actor!, { status }) });
  } catch (err) {
    next(err);
  }
});

requestRoutes.post("/requests", async (req, res, next) => {
  try {
    const input = createRequestSchema.parse(req.body);
    res.status(201).json({ request: await createRequest(req.actor!, input, "dashboard") });
  } catch (err) {
    next(err);
  }
});

requestRoutes.get("/requests/:id", async (req, res, next) => {
  try {
    const request = await getRequest(req.actor!, idParam(req.params.id));
    res.json({ request, audit: await listAudit(request.id) });
  } catch (err) {
    next(err);
  }
});

requestRoutes.patch("/requests/:id", async (req, res, next) => {
  try {
    const input = updateRequestSchema.parse(req.body);
    res.json({ request: await updateRequest(req.actor!, idParam(req.params.id), input, "dashboard") });
  } catch (err) {
    next(err);
  }
});

for (const [path, decision] of [
  ["approve", "approved"],
  ["reject", "rejected"],
] as const) {
  requestRoutes.post(`/requests/:id/${path}`, requireRole("manager"), async (req, res, next) => {
    try {
      const { reason } = decisionSchema.parse(req.body ?? {});
      res.json({ request: await decideRequest(req.actor!, idParam(req.params.id), decision, reason) });
    } catch (err) {
      next(err);
    }
  });
}

requestRoutes.get("/summary", async (req, res, next) => {
  try {
    const month = monthSchema.parse(req.query.month || undefined);
    res.json({ summary: await getSummary(req.actor!, month) });
  } catch (err) {
    next(err);
  }
});
