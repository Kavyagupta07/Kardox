import type { FinancialSnapshot } from "@afi/shared-types";
import { computeCompleteness } from "@afi/financial-engine";
import type { ProfileUpdateInput } from "@afi/validation";
import { emptyProfile, type ProfileData } from "../store/db.js";
import type { Store } from "../store/store.js";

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
    const sections = [
      "income",
      "expenses",
      "accounts",
      "assets",
      "liabilities",
      "investments",
      "insurance",
      "goals",
    ] as const;

    let changed = false;
    for (const section of sections) {
      const value = input[section];
      if (value !== undefined) {
        (profile[section] as unknown) = value;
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
