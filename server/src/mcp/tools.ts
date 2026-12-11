import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z, ZodError } from "zod";
import { config } from "../config.js";
import {
  CATEGORIES,
  createRequestSchema,
  monthSchema,
  STATUSES,
  todayInIndia,
  updateRequestSchema,
  type Actor,
} from "../lib/domain.js";
import { AppError } from "../lib/errors.js";
import { logError } from "../lib/logger.js";
import { createRequest, listRequests, updateRequest, type SpendRequest } from "../services/requestService.js";
import { getSummary } from "../services/summaryService.js";

/**
 * The tools Claude can call. Claude always acts AS the user who owns the MCP token,
 * with that user's permissions. There is deliberately NO approve/reject tool:
 * a human manager must make every money decision in the dashboard.
 */

type ToolResult = { content: Array<{ type: "text"; text: string }>; isError?: boolean };

const ok = (text: string, data?: unknown): ToolResult => ({
  content: [{ type: "text", text: data === undefined ? text : `${text}\n\n${JSON.stringify(data, null, 2)}` }],
});

function fail(err: unknown): ToolResult {
  let message = "Something went wrong on the SpendSnap server.";
  if (err instanceof ZodError) {
    message = "Invalid input: " + err.issues.map((i) => `${i.path.join(".") || "input"}: ${i.message}`).join("; ");
  } else if (err instanceof AppError) {
    message = err.message;
  } else {
    logError("mcp", err);
  }
  return { content: [{ type: "text", text: message }], isError: true };
}

const link = (id: number) => `${config.appUrl}/requests/${id}`;

/** Compact view for Claude: fewer tokens, includes a link back to the dashboard. */
const brief = (r: SpendRequest) => ({
  id: r.id,
  title: r.title,
  vendor: r.vendor,
  amount: r.amount_display,
  expense_date: r.expense_date,
  category: r.category,
  status: r.status,
  submitted_by: r.created_by.name,
  note: r.note,
  decision_reason: r.decision_reason,
  link: link(r.id),
});

const amountDescription =
  "Amount in Indian Rupees (INR) as a number, e.g. 1250.50. Max 2 decimal places. " +
  "If the receipt is in another currency, ask the user for the INR amount instead of guessing.";

export function buildMcpServer(actor: Actor): McpServer {
  const server = new McpServer(
    { name: "spendsnap", version: "1.0.0" },
    {
      instructions:
        `You are connected to SpendSnap, an expense-request app, acting as ${actor.name} (${actor.role}). ` +
        `Use create_request to submit expenses (for example from a receipt photo). ` +
        `Requests start as "pending"; only a human manager can approve or reject them in the SpendSnap dashboard. ` +
        `Today's date in India is ${todayInIndia()}. Always share the dashboard link after creating a request.`,
    },
  );

  server.registerTool(
    "create_request",
    {
      title: "Submit an expense request",
      description:
        "Create a new expense/spend request in SpendSnap. It starts as 'pending' and appears in the dashboard " +
        "for a manager to review. Use this after reading a receipt or when the user describes an expense.",
      inputSchema: {
        title: z.string().describe("Short description, e.g. 'Client lunch with Acme team'"),
        vendor: z.string().describe("Merchant or vendor name as printed on the receipt"),
        amount: z.union([z.number(), z.string()]).describe(amountDescription),
        expense_date: z.string().describe("Date of the expense, YYYY-MM-DD. Cannot be in the future."),
        category: z.enum(CATEGORIES).describe("Expense category"),
        note: z.string().optional().describe("Optional extra detail: purpose, attendees, trip name, etc."),
      },
    },
    async (args) => {
      try {
        const input = createRequestSchema.parse(args);
        const created = await createRequest(actor, input, "claude");
        return ok(
          `Created request #${created.id} for ${created.amount_display}. It is pending manager approval. ` +
            `View or edit it here: ${link(created.id)}`,
          brief(created),
        );
      } catch (err) {
        return fail(err);
      }
    },
  );

  server.registerTool(
    "list_requests",
    {
      title: "List expense requests",
      description:
        actor.role === "manager"
          ? "List the team's expense requests, newest first. Optionally filter by status."
          : "List your own expense requests, newest first. Optionally filter by status.",
      inputSchema: {
        status: z.enum(STATUSES).optional().describe("Filter by status"),
        limit: z.number().int().min(1).max(50).optional().describe("Max results (default 20)"),
      },
      annotations: { readOnlyHint: true },
    },
    async ({ status, limit }) => {
      try {
        const rows = await listRequests(actor, { status, limit: limit ?? 20 });
        if (rows.length === 0) return ok(status ? `No ${status} requests found.` : "No requests found.");
        return ok(`Found ${rows.length} request(s).`, rows.map(brief));
      } catch (err) {
        return fail(err);
      }
    },
  );

  server.registerTool(
    "update_request",
    {
      title: "Edit a pending expense request",
      description:
        "Change fields on an existing request. Only PENDING requests can be edited; approved or rejected " +
        "requests are locked. Only pass the fields that should change.",
      inputSchema: {
        id: z.number().int().positive().describe("Request id, e.g. 12"),
        title: z.string().optional(),
        vendor: z.string().optional(),
        amount: z.union([z.number(), z.string()]).optional().describe(amountDescription),
        expense_date: z.string().optional().describe("YYYY-MM-DD"),
        category: z.enum(CATEGORIES).optional(),
        note: z.string().optional(),
      },
    },
    async ({ id, ...fields }) => {
      try {
        const input = updateRequestSchema.parse(fields);
        const updated = await updateRequest(actor, id, input, "claude");
        return ok(`Updated request #${updated.id}. ${link(updated.id)}`, brief(updated));
      } catch (err) {
        return fail(err);
      }
    },
  );

  server.registerTool(
    "get_spend_summary",
    {
      title: "Spend summary for a month",
      description:
        "Get totals for a month. Total spent counts APPROVED requests only; pending amount counts PENDING " +
        "requests; rejected requests are never counted as spend." +
        (actor.role === "manager" ? " Includes team-wide category budgets." : " Covers your own requests only."),
      inputSchema: {
        month: z.string().optional().describe("Month as YYYY-MM. Defaults to the current month."),
      },
      annotations: { readOnlyHint: true },
    },
    async ({ month }) => {
      try {
        const summary = await getSummary(actor, monthSchema.parse(month || undefined));
        return ok(
          `${summary.month} (${summary.scope}): spent ${summary.total_spent.display} (approved), ` +
            `${summary.pending_amount.display} pending, ${summary.counts.rejected} rejected.`,
          summary,
        );
      } catch (err) {
        return fail(err);
      }
    },
  );

  return server;
}
