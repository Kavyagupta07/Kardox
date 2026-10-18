import { z } from "zod";

/** Money arrives from clients as integer minor units (paise). */
export const paise = z
  .number()
  .int("Amount must be whole paise (integer minor units)")
  .finite();

export const nonNegativePaise = paise.refine((v) => v >= 0, "Amount cannot be negative");

export const positivePaise = paise.refine((v) => v > 0, "Amount must be greater than zero");

export const ratePct = z
  .number()
  .min(0, "Rate cannot be negative")
  .max(100, "Rate looks implausible (max 100%)");

export const monthsField = z.number().int().min(1).max(720);

export const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}/, "Expected an ISO date (YYYY-MM-DD)");

export const currency = z.literal("INR");

export const frequency = z.enum(["daily", "weekly", "monthly", "annual", "one_time"]);
export const variability = z.enum(["fixed", "variable", "irregular"]);

export const profileType = z.enum([
  "student",
  "salaried",
  "freelancer",
  "homemaker",
  "business_owner",
  "other",
]);

export const tone = z.enum(["neutral", "direct", "playful"]);
