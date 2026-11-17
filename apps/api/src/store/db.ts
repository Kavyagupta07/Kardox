import type {
  Account,
  Asset,
  AuditLog,
  ConsentRecord,
  DataConsent,
  DailyPlan,
  DecisionResult,
  ExpenseItem,
  Goal,
  IncomeSource,
  ImportBatch,
  InsurancePolicy,
  Investment,
  LegalAcceptance,
  PlanSettings,
  Liability,
  ScenarioType,
  Transaction,
  User,
  UserPreferences,
} from "@afi/shared-types";

export interface StoredDecision {
  result: DecisionResult;
  request: { type: ScenarioType; params: Record<string, unknown> };
}

export interface ProfileData {
  income: IncomeSource[];
  expenses: ExpenseItem[];
  accounts: Account[];
  assets: Asset[];
  liabilities: Liability[];
  investments: Investment[];
  insurance: InsurancePolicy[];
  goals: Goal[];
  dataVersion: number;
  completeness: number;
  lastCalculatedAt: string | null;
  onboardedAt: string | null;
}

/** Id prefix for each item list in a profile (matches the seed data). */
export const PROFILE_ID_PREFIX = {
  income: "inc",
  expenses: "exp",
  accounts: "acc",
  assets: "ast",
  liabilities: "lia",
  investments: "inv",
  insurance: "ins",
  goals: "goal",
} as const;

export type ProfileSection = keyof typeof PROFILE_ID_PREFIX;
export const PROFILE_SECTIONS = Object.keys(PROFILE_ID_PREFIX) as ProfileSection[];

export interface CredentialRecord {
  userId: string;
  passwordHash: string;
}

export interface SessionRecord {
  tokenHash: string;
  userId: string;
  createdAt: string;
  expiresAt: string;
  revokedAt: string | null;
}

export interface EmailTokenRecord {
  tokenHash: string;
  userId: string;
  createdAt: string;
  expiresAt: string;
  usedAt: string | null;
}

export interface DeletionRequest {
  id: string;
  userId: string;
  requestedAt: string;
  status: "pending" | "completed";
}

/**
 * Restricted source-payload layer (brief section 3). The raw upload is kept
 * only encrypted, never returned by any route and never logged, and is
 * removed by the retention job after `retainUntil`.
 */
export interface SourcePayload {
  id: string;
  userId: string;
  importBatchId: string;
  createdAt: string;
  retainUntil: string;
  sizeBytes: number;
  sha256: string;
  /** AES-256-GCM: base64 iv.tag.ciphertext */
  sealed: string;
}

export interface Db {
  version: number;
  users: User[];
  credentials: CredentialRecord[];
  sessions: SessionRecord[];
  emailTokens: EmailTokenRecord[];
  preferences: UserPreferences[];
  consents: ConsentRecord[];
  profiles: Record<string, ProfileData>;
  transactions: Record<string, Transaction[]>;
  decisions: Record<string, StoredDecision[]>;
  auditLogs: AuditLog[];
  deletionRequests: DeletionRequest[];
  /** Brief CONS-3: three separate stores. `consents` = processing purposes. */
  legalAcceptances: LegalAcceptance[];
  dataConsents: DataConsent[];
  importBatches: ImportBatch[];
  sourcePayloads: SourcePayload[];
  /** Derived layer: last computed plan per date (evidence trail, recomputable). */
  planSnapshots: Record<string, DailyPlan[]>;
  planSettings: Record<string, PlanSettings>;
}

export function emptyProfile(): ProfileData {
  return {
    income: [],
    expenses: [],
    accounts: [],
    assets: [],
    liabilities: [],
    investments: [],
    insurance: [],
    goals: [],
    dataVersion: 1,
    completeness: 0,
    lastCalculatedAt: null,
    onboardedAt: null,
  };
}

export const DB_VERSION = 3;

export function createEmptyDb(): Db {
  return {
    version: DB_VERSION,
    users: [],
    credentials: [],
    sessions: [],
    emailTokens: [],
    preferences: [],
    consents: [],
    profiles: {},
    transactions: {},
    decisions: {},
    auditLogs: [],
    deletionRequests: [],
    legalAcceptances: [],
    dataConsents: [],
    importBatches: [],
    sourcePayloads: [],
    planSnapshots: {},
    planSettings: {},
  };
}
