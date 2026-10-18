import type { AuditLog } from "@afi/shared-types";
import { newId } from "../lib/ids.js";
import type { Store } from "../store/store.js";

export function audit(
  store: Store,
  entry: {
    actor: string;
    action: string;
    target: string;
    requestId: string;
    result?: AuditLog["result"];
  },
): void {
  store.update((db) => {
    db.auditLogs.push({
      id: newId("audit"),
      actor: entry.actor,
      action: entry.action,
      target: entry.target,
      timestamp: new Date().toISOString(),
      requestId: entry.requestId,
      result: entry.result ?? "ok",
    });
    // Keep the log bounded in the prototype store.
    if (db.auditLogs.length > 5000) db.auditLogs.splice(0, db.auditLogs.length - 5000);
  });
}
