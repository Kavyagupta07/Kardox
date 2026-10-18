import { config } from "../config.js";
import { randomToken, sha256Hex } from "../lib/crypto.js";
import { newId } from "../lib/ids.js";
import type { Store } from "../store/store.js";

export function createSession(
  store: Store,
  userId: string,
): { token: string; expiresAt: string } {
  const token = randomToken(32);
  const now = new Date();
  const expiresAt = new Date(
    now.getTime() + config.sessionTtlHours * 60 * 60 * 1000,
  ).toISOString();
  store.update((db) => {
    db.sessions.push({
      tokenHash: sha256Hex(token),
      userId,
      createdAt: now.toISOString(),
      expiresAt,
      revokedAt: null,
    });
  });
  return { token, expiresAt };
}

export function resolveSession(store: Store, rawToken: string): string | null {
  const tokenHash = sha256Hex(rawToken);
  const session = store.read().sessions.find((s) => s.tokenHash === tokenHash);
  if (!session) return null;
  if (session.revokedAt) return null;
  if (new Date(session.expiresAt).getTime() < Date.now()) return null;
  return session.userId;
}

export function revokeSession(store: Store, rawToken: string): void {
  const tokenHash = sha256Hex(rawToken);
  store.update((db) => {
    const session = db.sessions.find((s) => s.tokenHash === tokenHash);
    if (session) session.revokedAt = new Date().toISOString();
  });
}

export function createEmailToken(store: Store, userId: string): string {
  const token = randomToken(24);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + 24 * 60 * 60 * 1000).toISOString();
  store.update((db) => {
    db.emailTokens.push({
      tokenHash: sha256Hex(token),
      userId,
      createdAt: now.toISOString(),
      expiresAt,
      usedAt: null,
    });
  });
  return token;
}

export function consumeEmailToken(store: Store, rawToken: string): string | null {
  const tokenHash = sha256Hex(rawToken);
  return store.update((db) => {
    const record = db.emailTokens.find((t) => t.tokenHash === tokenHash);
    if (!record) return null;
    if (record.usedAt) return null;
    if (new Date(record.expiresAt).getTime() < Date.now()) return null;
    record.usedAt = new Date().toISOString();
    return record.userId;
  });
}

export function recordConsent(store: Store, userId: string, purpose: string): void {
  store.update((db) => {
    db.consents.push({
      id: newId("consent"),
      userId,
      purpose,
      noticeVersion: "2026-10-15",
      grantedAt: new Date().toISOString(),
      revokedAt: null,
    });
  });
}
