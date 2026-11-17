import { z } from "zod";
import { isoDate, positivePaise, nonNegativePaise } from "./primitives.js";
import { transactionTag } from "./profile.js";

/** Strict calendar date, YYYY-MM-DD only (no time part). */
export const calendarDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Expected YYYY-MM-DD");

export const planQuerySchema = z.object({
  /** The client's local date. Optional; the server falls back to its own date. */
  date: calendarDate.optional(),
});

export const planSettingsSchema = z.object({
  savingsTargetMinor: nonNegativePaise.refine((v) => v <= 100_000_000_00, "Savings target looks implausible"),
});

export const planSimulateSchema = z.object({
  amountMinor: positivePaise.refine((v) => v <= 100_000_000_00, "Amount looks implausible"),
  tag: transactionTag.nullable().optional(),
  date: calendarDate.optional(),
});

/** Upload limits (SEC-5). */
export const CSV_MAX_BYTES = 512 * 1024;
export const CSV_MAX_ROWS = 5000;

export const csvImportSchema = z.object({
  consentId: z.string().min(1).max(64),
  fileName: z
    .string()
    .trim()
    .min(1)
    .max(120)
    .regex(/^[^/\\\0]+\.csv$/i, "Only .csv files can be imported"),
  content: z.string().min(1, "The file is empty").max(CSV_MAX_BYTES, "The file is larger than 512 KB"),
  dryRun: z.boolean().default(false),
});

export const consentRequestSchema = z.object({
  provider: z.literal("manual_csv").default("manual_csv"),
  dataFrom: isoDate.optional(),
  dataTo: isoDate.optional(),
  validityDays: z.number().int().min(1).max(365).default(180),
});

export const legalAcceptSchema = z.object({
  document: z.enum(["terms", "privacy_notice"]),
  version: z.string().min(1).max(32),
});

export const deleteAccountSchema = z.object({
  confirm: z.literal("DELETE", { errorMap: () => ({ message: 'Type DELETE to confirm' }) }),
});

export const transactionListQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(200).default(20),
  category: z.string().max(60).optional(),
  direction: z.enum(["credit", "debit"]).optional(),
  source: z.enum(["manual", "csv", "aa", "seed"]).optional(),
  tag: transactionTag.optional(),
  importBatchId: z.string().max(64).optional(),
  reviewStatus: z.enum(["confirmed", "needs_review", "corrected"]).optional(),
});

export const transactionPatchSchema = z.object({
  category: z.string().trim().min(1).max(60).optional(),
  description: z.string().trim().min(1).max(140).optional(),
  tag: transactionTag.nullable().optional(),
  reviewStatus: z.enum(["confirmed", "needs_review", "corrected"]).optional(),
});
