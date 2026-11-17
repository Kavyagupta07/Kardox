import { newId } from "../lib/ids.js";
import type { Store } from "../store/store.js";

export interface DeletionSummary {
  transactions: number;
  importBatches: number;
  sourcePayloads: number;
  planSnapshots: number;
  decisions: number;
  dataConsents: number;
}

/**
 * PRIV-2: erases a user across all three data layers (source payloads,
 * normalized records, derived intelligence) plus identity and sessions.
 * Audit rows are kept because they hold no financial data, only the opaque
 * user id, action and time. Exact legal retention: open decision D5.
 */
export function deleteAccount(store: Store, userId: string): DeletionSummary {
  return store.update((db) => {
    const summary: DeletionSummary = {
      transactions: db.transactions[userId]?.length ?? 0,
      importBatches: db.importBatches.filter((b) => b.userId === userId).length,
      sourcePayloads: db.sourcePayloads.filter((p) => p.userId === userId).length,
      planSnapshots: db.planSnapshots[userId]?.length ?? 0,
      decisions: db.decisions[userId]?.length ?? 0,
      dataConsents: db.dataConsents.filter((c) => c.userId === userId).length,
    };

    // Source layer
    db.sourcePayloads = db.sourcePayloads.filter((p) => p.userId !== userId);
    // Normalized layer
    delete db.transactions[userId];
    db.importBatches = db.importBatches.filter((b) => b.userId !== userId);
    delete db.profiles[userId];
    // Derived layer
    delete db.planSnapshots[userId];
    delete db.planSettings[userId];
    delete db.decisions[userId];
    // Consents, identity, sessions
    db.dataConsents = db.dataConsents.filter((c) => c.userId !== userId);
    db.legalAcceptances = db.legalAcceptances.filter((a) => a.userId !== userId);
    db.consents = db.consents.filter((c) => c.userId !== userId);
    db.preferences = db.preferences.filter((p) => p.userId !== userId);
    db.credentials = db.credentials.filter((c) => c.userId !== userId);
    db.sessions = db.sessions.filter((s) => s.userId !== userId);
    db.emailTokens = db.emailTokens.filter((t) => t.userId !== userId);
    db.users = db.users.filter((u) => u.id !== userId);
    db.deletionRequests = db.deletionRequests.filter((r) => r.userId !== userId);
    db.deletionRequests.push({ id: newId("del"), userId, requestedAt: new Date().toISOString(), status: "completed" });
    return summary;
  });
}
