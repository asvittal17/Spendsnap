import { z } from "zod";
import { rupeesToPaise } from "./money.js";

export const CATEGORIES = [
  "travel",
  "meals",
  "lodging",
  "software",
  "office_supplies",
  "equipment",
  "marketing",
  "training",
  "other",
] as const;
export type Category = (typeof CATEGORIES)[number];

export const STATUSES = ["pending", "approved", "rejected"] as const;
export type Status = (typeof STATUSES)[number];

export type Role = "employee" | "manager";
export type Source = "claude" | "dashboard";

export interface Actor {
  id: number;
  name: string;
  email: string;
  role: Role;
}

/** Today's date (YYYY-MM-DD) in India, so "future date" checks match the user's calendar. */
export function todayInIndia(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
}

const amountField = z
  .union([z.string(), z.number()])
  .transform((value, ctx) => {
    try {
      return rupeesToPaise(value);
    } catch (e) {
      ctx.addIssue({ code: "custom", message: (e as Error).message });
      return z.NEVER;
    }
  });

const dateField = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be YYYY-MM-DD")
  .refine((d) => !Number.isNaN(Date.parse(`${d}T00:00:00Z`)), "Invalid date")
  .refine((d) => d <= todayInIndia(), "Expense date cannot be in the future")
  .refine((d) => d >= "2000-01-01", "Expense date is too far in the past");

const text = (max: number) => z.string().trim().min(1).max(max);

export const createRequestSchema = z.object({
  title: text(120),
  vendor: text(120),
  amount: amountField,
  currency: z.literal("INR").optional().default("INR"),
  expense_date: dateField,
  category: z.enum(CATEGORIES),
  note: z.string().trim().max(1000).optional().nullable(),
});
export type CreateRequestInput = z.output<typeof createRequestSchema>;

export const updateRequestSchema = z
  .object({
    title: text(120).optional(),
    vendor: text(120).optional(),
    amount: amountField.optional(),
    expense_date: dateField.optional(),
    category: z.enum(CATEGORIES).optional(),
    note: z.string().trim().max(1000).nullable().optional(),
  })
  .refine((o) => Object.values(o).some((v) => v !== undefined), "Provide at least one field to change");
export type UpdateRequestInput = z.output<typeof updateRequestSchema>;

export const decisionSchema = z.object({
  reason: z.string().trim().max(500).optional(),
});

export const monthSchema = z
  .string()
  .regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Month must be YYYY-MM")
  .optional();
