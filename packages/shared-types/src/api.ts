import type { Paise } from "./money.js";
import type {
  Asset,
  Goal,
  IncomeSource,
  InsurancePolicy,
  Investment,
  Liability,
  ProfileType,
  Tone,
  Transaction,
  UserPreferences,
} from "./domain.js";
import type { DecisionResult, ScenarioType } from "./decision.js";

export interface ApiError {
  error: {
    code: string;
    message: string;
    requestId: string;
    details?: unknown;
  };
}

export interface SessionUser {
  id: string;
  email: string;
  verified: boolean;
  preferences: UserPreferences | null;
}

export interface AuthResponse {
  token: string;
  user: SessionUser;
}

export interface SignupRequest {
  email: string;
  password: string;
  displayName: string;
  profileType: ProfileType;
}

export interface VerifyEmailRequest {
  token: string;
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface DashboardMetrics {
  totalAssets: Paise;
  totalLiabilities: Paise;
  netWorth: Paise;
  monthlyIncome: Paise;
  monthlyExpenses: Paise;
  monthlyDebtPayments: Paise;
  availableCashFlow: Paise;
  savingsRatePct: number | null;
  emergencyBufferMonths: number | null;
  monthlyIncomeIsEstimate: boolean;
  asOf: string;
}

export interface DashboardResponse {
  metrics: DashboardMetrics;
  completeness: number;
  goals: Goal[];
  recentTransactions: Transaction[];
  insights: Insight[];
  warnings: string[];
}

export interface Insight {
  id: string;
  tone: "positive" | "neutral" | "attention";
  title: string;
  detail: string;
}

export interface FinancialTwinResponse {
  snapshotId: string;
  dataVersion: number;
  createdAt: string;
  currency: "INR";
  completeness: number;
  income: IncomeSource[];
  expenses: import("./domain.js").ExpenseItem[];
  accounts: import("./domain.js").Account[];
  assets: Asset[];
  liabilities: Liability[];
  investments: Investment[];
  insurance: InsurancePolicy[];
  goals: Goal[];
  fields: FieldExplanation[];
}

export interface FieldExplanation {
  field: string;
  why: string;
  affects: string[];
  present: boolean;
}

export interface ScenarioRequest {
  type: ScenarioType;
  question?: string;
  params: Record<string, unknown>;
}

export interface DecisionsListResponse {
  decisions: DecisionResult[];
}

export interface ChatRequest {
  message: string;
  context?: Record<string, unknown>;
}

export interface ChatResponse {
  intent: ScenarioType | "profile_query" | "general" | "unsupported";
  reply: string;
  decision: DecisionResult | null;
  missingInputs: string[];
  isDemo: boolean;
}
