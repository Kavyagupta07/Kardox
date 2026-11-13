import type { ImportBatch, ImportResult } from "@afi/shared-types";
import { config } from "../config.js";
import { sha256Hex } from "../lib/crypto.js";
import { ApiError } from "../lib/errors.js";
import { newId } from "../lib/ids.js";
import { seal } from "../lib/payloadVault.js";
import type { ProviderRegistry } from "../providers/index.js";
import type { SourcePayload } from "../store/db.js";
import type { Store } from "../store/store.js";
import { ingestTransactions } from "./ingestion.js";

/**
 * CSV import: provider fetch (consent-gated) -> normalize -> ingest -> keep
 * the raw file sealed in the restricted payload store. A dry run does the
 * same parsing and dedupe check but writes nothing.
 */
export async function importCsv(
  store: Store,
  providers: ProviderRegistry,
  userId: string,
  input: { consentId: string; fileName: string; content: string; dryRun: boolean },
  now: Date = new Date(),
): Promise<ImportResult> {
  const consent = store.read().dataConsents.find((c) => c.id === input.consentId && c.userId === userId);
  if (!consent) throw ApiError.notFound("Consent not found");

  const provider = providers(consent.provider);
  const data = await provider.fetchFinancialInformation({
    userId,
    consentId: input.consentId,
    upload: { fileName: input.fileName, content: input.content },
  });

  const rowCount = data.records.length + data.rowErrors.length;
  if (data.records.length === 0 && data.rowErrors.length > 0 && !input.dryRun) {
    throw new ApiError(422, "no_valid_rows", "None of the rows could be read. Check the date and amount columns.", {
      rowErrors: data.rowErrors.slice(0, 50),
    });
  }

  const batchId = newId("imp");
  const payloadId = newId("payload");
  const outcome = ingestTransactions(
    store,
    userId,
    data.records,
    { source: "csv", importBatchId: batchId, sourcePayloadRef: payloadId },
    { dryRun: input.dryRun, now },
  );

  const preview = (input.dryRun ? outcome.inserted : outcome.inserted.slice(0, 5)).slice(0, 5).map((t) => ({
    occurredAt: t.occurredAt,
    amountMinor: t.amountMinor,
    direction: t.direction,
    description: t.description,
    category: t.category,
  }));

  if (input.dryRun) {
    return {
      dryRun: true,
      batch: null,
      rowCount,
      importedCount: outcome.inserted.length,
      duplicateCount: outcome.duplicates.length,
      errorCount: data.rowErrors.length,
      rowErrors: data.rowErrors.slice(0, 50),
      preview,
    };
  }

  const at = now.toISOString();
  const payload: SourcePayload = {
    id: payloadId,
    userId,
    importBatchId: batchId,
    createdAt: at,
    retainUntil: new Date(now.getTime() + config.payloadRetentionDays * 86_400_000).toISOString(),
    sizeBytes: Buffer.byteLength(data.rawPayload, "utf8"),
    sha256: sha256Hex(data.rawPayload),
    sealed: seal(data.rawPayload),
  };
  const batch: ImportBatch = {
    id: batchId,
    userId,
    source: "csv",
    fileName: input.fileName,
    consentId: input.consentId,
    createdAt: at,
    rowCount,
    importedCount: outcome.inserted.length,
    duplicateCount: outcome.duplicates.length,
    errorCount: data.rowErrors.length,
    sourcePayloadRef: payloadId,
    status: "completed",
  };
  store.update((db) => {
    db.sourcePayloads.push(payload);
    db.importBatches.push(batch);
    const consentRow = db.dataConsents.find((c) => c.id === input.consentId);
    const lastFetch = consentRow?.events.at(-1);
    if (lastFetch && lastFetch.type === "fetch") lastFetch.ref = batchId;
  });

  return {
    dryRun: false,
    batch,
    rowCount,
    importedCount: outcome.inserted.length,
    duplicateCount: outcome.duplicates.length,
    errorCount: data.rowErrors.length,
    rowErrors: data.rowErrors.slice(0, 50),
    preview,
  };
}

/** DATA-4: delete an import batch, its transactions and its raw payload. */
export function deleteImportBatch(store: Store, userId: string, batchId: string): { removedTransactions: number } | null {
  return store.update((db) => {
    const batch = db.importBatches.find((b) => b.id === batchId && b.userId === userId);
    if (!batch) return null;
    const list = db.transactions[userId] ?? [];
    const before = list.length;
    db.transactions[userId] = list.filter((t) => t.importBatchId !== batchId);
    db.sourcePayloads = db.sourcePayloads.filter((p) => !(p.importBatchId === batchId && p.userId === userId));
    batch.status = "deleted";
    batch.sourcePayloadRef = null;
    return { removedTransactions: before - db.transactions[userId]!.length };
  });
}
