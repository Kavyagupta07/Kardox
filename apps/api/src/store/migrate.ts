import type { Transaction } from "@afi/shared-types";
import { sha256Hex } from "../lib/crypto.js";
import { createEmptyDb, DB_VERSION, type Db } from "./db.js";

interface LegacyTransaction {
  id: string;
  userId: string;
  date: string;
  description: string;
  amount: number;
  currency: "INR";
  category: string;
  source: "manual" | "import" | "seed";
  reviewStatus: Transaction["reviewStatus"];
}

function isLegacy(t: unknown): t is LegacyTransaction {
  return typeof t === "object" && t !== null && "date" in t && "amount" in t && !("amountMinor" in t);
}

/**
 * v1 -> v2: transactions move to the normalized shape from the brief
 * (positive amountMinor + direction, provenance, dedupeKey). Legacy rows kept
 * a sign in `amount` only for manual income; seed rows were all positive, so
 * the "Income" category is the most reliable credit signal.
 */
export function migrate(raw: Partial<Db> & { version?: number }): Db {
  const db: Db = { ...createEmptyDb(), ...raw } as Db;
  if ((raw.version ?? 1) >= DB_VERSION) return db;

  const now = new Date().toISOString();
  for (const [userId, list] of Object.entries(db.transactions)) {
    db.transactions[userId] = (list as unknown[]).map((t) => {
      if (!isLegacy(t)) return t as Transaction;
      const credit = t.amount > 0 && (t.category.toLowerCase() === "income" || t.source === "manual");
      return {
        id: t.id,
        userId,
        accountId: null,
        occurredAt: t.date.slice(0, 10),
        amountMinor: Math.abs(Math.round(t.amount)),
        currency: "INR",
        direction: credit ? "credit" : "debit",
        description: t.description,
        category: t.category,
        tag: null,
        source: t.source === "import" ? "csv" : t.source,
        sourceRef: `legacy:${t.id}`,
        importBatchId: null,
        dedupeKey: sha256Hex(`${userId}|legacy|${t.id}`),
        sourcePayloadRef: null,
        reviewStatus: t.reviewStatus,
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
      } satisfies Transaction;
    });
  }
  db.version = DB_VERSION;
  return db;
}
