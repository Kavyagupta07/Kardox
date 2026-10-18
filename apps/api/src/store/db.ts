import type {
  Account,
  Asset,
  AuditLog,
  ConsentRecord,
  DecisionResult,
  ExpenseItem,
  Goal,
  IncomeSource,
  InsurancePolicy,
  Investment,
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

export function createEmptyDb(): Db {
  return {
    version: 1,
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
  };
}
