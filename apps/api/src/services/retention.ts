import type { Store } from "../store/store.js";
import { audit } from "./audit.js";

/**
 * PRIV-3: deletes raw source payloads past their retention date and audits
 * each removal. Normalized transactions are kept; only the pointer is cleared.
 */
export function purgeExpiredPayloads(store: Store, now: Date = new Date()): number {
  const cutoff = now.toISOString();
  const expired = store.read().sourcePayloads.filter((p) => p.retainUntil <= cutoff);
  if (expired.length === 0) return 0;

  const ids = new Set(expired.map((p) => p.id));
  store.update((db) => {
    db.sourcePayloads = db.sourcePayloads.filter((p) => !ids.has(p.id));
    for (const batch of db.importBatches) if (batch.sourcePayloadRef && ids.has(batch.sourcePayloadRef)) batch.sourcePayloadRef = null;
    for (const list of Object.values(db.transactions)) {
      for (const t of list) if (t.sourcePayloadRef && ids.has(t.sourcePayloadRef)) t.sourcePayloadRef = null;
    }
  });
  for (const p of expired) {
    audit(store, { actor: "system:retention", action: "retention.payload_purged", target: p.id, requestId: "scheduled" });
  }
  return expired.length;
}

/** Runs the purge now and then on an interval. Returns a stop function. */
export function scheduleRetention(store: Store, intervalMs = 60 * 60 * 1000): () => void {
  purgeExpiredPayloads(store);
  const timer = setInterval(() => purgeExpiredPayloads(store), intervalMs);
  timer.unref();
  return () => clearInterval(timer);
}
