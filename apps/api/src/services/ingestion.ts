import { TRANSACTION_TAGS, type NormalizedRecordInput, type Transaction, type TransactionSource } from "@afi/shared-types";
import { sha256Hex } from "../lib/crypto.js";
import { ApiError } from "../lib/errors.js";
import { newId } from "../lib/ids.js";
import type { Store } from "../store/store.js";

export interface Provenance {
  source: TransactionSource;
  importBatchId?: string | null;
  sourcePayloadRef?: string | null;
}

export interface IngestOutcome {
  inserted: Transaction[];
  duplicates: Transaction[];
  /** Statement rows that match an existing manual entry; stored but flagged for review. */
  flaggedForReview: number;
}

/** Statement-like sources share one dedupe namespace so a future AA feed dedupes against CSV. */
const namespace = (source: TransactionSource) => (source === "manual" || source === "seed" ? source : "statement");

export function dedupeKeyFor(userId: string, record: NormalizedRecordInput, source: TransactionSource): string {
  if (source === "manual" || source === "seed") {
    // Two identical coffees on one day are legitimate; only a retried request
    // (same client idempotency key) is a duplicate.
    return sha256Hex(`${userId}|${namespace(source)}|${record.sourceRef ?? newId("nokey")}`);
  }
  const identity = `${record.occurredAt}|${record.amountMinor}|${record.direction}|${record.description.trim().toLowerCase()}|${record.occurrence}`;
  return sha256Hex(`${userId}|${namespace(source)}|${identity}`);
}

/** DATA-2: one normalizer for every source. Throws on anything the engine could not trust. */
export function normalizeRecord(record: NormalizedRecordInput): NormalizedRecordInput {
  if (!Number.isSafeInteger(record.amountMinor) || record.amountMinor <= 0) {
    throw new ApiError(422, "invalid_amount", "Amounts must be positive whole paise.");
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(record.occurredAt)) throw new ApiError(422, "invalid_date", "Dates must be YYYY-MM-DD.");
  if (record.direction !== "credit" && record.direction !== "debit") throw new ApiError(422, "invalid_direction", "Unknown direction.");
  if (record.tag !== null && !TRANSACTION_TAGS.includes(record.tag)) throw new ApiError(422, "invalid_tag", "Unknown tag.");
  const description = record.description.replace(/\s+/g, " ").trim().slice(0, 140);
  if (!description) throw new ApiError(422, "invalid_description", "A description is required.");
  const category = record.category.trim().slice(0, 60) || (record.direction === "credit" ? "Income" : "Other");
  return { ...record, description, category };
}

/**
 * The only code path that writes transactions (DATA-2). Manual quick-add,
 * CSV import and any future adapter all call this; routes never push into
 * db.transactions directly.
 */
export function ingestTransactions(
  store: Store,
  userId: string,
  raw: NormalizedRecordInput[],
  provenance: Provenance,
  opts: { dryRun?: boolean; now?: Date } = {},
): IngestOutcome {
  const records = raw.map(normalizeRecord);
  const at = (opts.now ?? new Date()).toISOString();

  const run = (list: Transaction[]): IngestOutcome => {
    const byKey = new Map(list.map((t) => [t.dedupeKey, t]));
    const manualIndex = new Set(
      list.filter((t) => t.source === "manual" && !t.deletedAt).map((t) => `${t.occurredAt}|${t.amountMinor}|${t.direction}`),
    );
    const outcome: IngestOutcome = { inserted: [], duplicates: [], flaggedForReview: 0 };

    for (const record of records) {
      const dedupeKey = dedupeKeyFor(userId, record, provenance.source);
      const existing = byKey.get(dedupeKey);
      if (existing) {
        outcome.duplicates.push(existing);
        continue;
      }
      const possibleManualDuplicate =
        provenance.source !== "manual" && manualIndex.has(`${record.occurredAt}|${record.amountMinor}|${record.direction}`);
      if (possibleManualDuplicate) outcome.flaggedForReview += 1;

      const txn: Transaction = {
        id: newId("txn"),
        userId,
        accountId: null,
        occurredAt: record.occurredAt,
        amountMinor: record.amountMinor,
        currency: "INR",
        direction: record.direction,
        description: record.description,
        category: record.category,
        tag: record.tag,
        source: provenance.source,
        sourceRef: record.sourceRef,
        importBatchId: provenance.importBatchId ?? null,
        dedupeKey,
        sourcePayloadRef: provenance.sourcePayloadRef ?? null,
        reviewStatus: possibleManualDuplicate ? "needs_review" : "confirmed",
        createdAt: at,
        updatedAt: at,
        deletedAt: null,
      };
      byKey.set(dedupeKey, txn);
      outcome.inserted.push(txn);
    }
    return outcome;
  };

  if (opts.dryRun) return run(store.read().transactions[userId] ?? []);

  return store.update((db) => {
    const list = (db.transactions[userId] ??= []);
    const outcome = run(list);
    list.push(...outcome.inserted);
    return outcome;
  });
}

/** Active (not soft-deleted) transactions for a user. */
export function activeTransactions(store: Store, userId: string): Transaction[] {
  return (store.read().transactions[userId] ?? []).filter((t) => !t.deletedAt);
}
