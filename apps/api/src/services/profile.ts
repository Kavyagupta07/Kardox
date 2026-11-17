import type { FinancialSnapshot } from "@afi/shared-types";
import { computeCompleteness } from "@afi/financial-engine";
import type { ProfileUpdateInput } from "@afi/validation";
import { newId } from "../lib/ids.js";
import { emptyProfile, PROFILE_ID_PREFIX, PROFILE_SECTIONS, type ProfileData } from "../store/db.js";
import type { Store } from "../store/store.js";

/**
 * Give every incoming item an `id` and `userId`. An id the client echoes back
 * is kept only if it already belongs to this user's section (so ids stay stable
 * and cannot be forged or duplicated); anything else gets a fresh id.
 */
function withIds<T extends { id?: string }>(
  items: T[],
  existing: ReadonlyArray<{ id?: string | null }>,
  userId: string,
  prefix: string,
): Array<T & { id: string; userId: string }> {
  const known = new Set(existing.map((e) => e.id).filter((id): id is string => !!id));
  const used = new Set<string>();
  return items.map((item) => {
    const id = item.id && known.has(item.id) && !used.has(item.id) ? item.id : newId(prefix);
    used.add(id);
    return { ...item, id, userId };
  });
}

export function getProfile(store: Store, userId: string): ProfileData {
  return (
    store.update((db) => {
      if (!db.profiles[userId]) db.profiles[userId] = emptyProfile();
      return db.profiles[userId]!;
    }) ?? emptyProfile()
  );
}

export function buildSnapshot(store: Store, userId: string): FinancialSnapshot {
  const db = store.read();
  const profile = db.profiles[userId] ?? emptyProfile();
  return {
    id: `snapshot_${userId}_v${profile.dataVersion}`,
    userId,
    createdAt: new Date().toISOString(),
    dataVersion: profile.dataVersion,
    currency: "INR",
    income: profile.income,
    expenses: profile.expenses,
    accounts: profile.accounts,
    assets: profile.assets,
    liabilities: profile.liabilities,
    investments: profile.investments,
    insurance: profile.insurance,
    goals: profile.goals,
    transactions: (db.transactions[userId] ?? []).filter((t) => !t.deletedAt),
  };
}

export function applyProfileUpdate(
  store: Store,
  userId: string,
  input: ProfileUpdateInput,
): ProfileData {
  return store.update((db) => {
    if (!db.profiles[userId]) db.profiles[userId] = emptyProfile();
    const profile = db.profiles[userId]!;
    let changed = false;
    for (const section of PROFILE_SECTIONS) {
      const value: Array<{ id?: string }> | undefined = input[section];
      if (value !== undefined) {
        (profile[section] as unknown) = withIds(value, profile[section], userId, PROFILE_ID_PREFIX[section]);
        changed = true;
      }
    }

    if (changed) profile.dataVersion += 1;
    if (input.completeOnboarding && !profile.onboardedAt) {
      profile.onboardedAt = new Date().toISOString();
    }

    const snapshot = {
      id: `snapshot_${userId}_v${profile.dataVersion}`,
      userId,
      createdAt: new Date().toISOString(),
      dataVersion: profile.dataVersion,
      currency: "INR" as const,
      income: profile.income,
      expenses: profile.expenses,
      accounts: profile.accounts,
      assets: profile.assets,
      liabilities: profile.liabilities,
      investments: profile.investments,
      insurance: profile.insurance,
      goals: profile.goals,
      transactions: (db.transactions[userId] ?? []).filter((t) => !t.deletedAt),
    };
    profile.completeness = computeCompleteness(snapshot).completeness;
    profile.lastCalculatedAt = new Date().toISOString();
    return profile;
  });
}
