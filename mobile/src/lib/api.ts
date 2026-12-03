import type {
  AuthResponse,
  ChatResponse,
  ConsentRequestResult,
  DashboardResponse,
  DataConsent,
  DecisionResult,
  FinancialTwinResponse,
  ImportBatch,
  ImportResult,
  LegalAcceptance,
  LegalDocument,
  LegalDocumentKind,
  PlanSettings,
  PlanSimulationResponse,
  PlanTodayResponse,
  SessionUser,
  Transaction,
  TransactionDirection,
  TransactionTag,
  UserPreferences,
} from "@afi/shared-types";
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";

// Android emulators reach the host machine at 10.0.2.2. On a physical device set
// EXPO_PUBLIC_API_URL to your computer's LAN address, e.g. http://192.168.1.20:4000
const HOST = process.env.EXPO_PUBLIC_API_URL ?? (Platform.OS === "android" ? "http://10.0.2.2:4000" : "http://localhost:4000");
export const BASE = `${HOST}/api/v1`;

const TOKEN_KEY = "moneyandmaps.token";
let memoryToken: string | null = null;

export async function loadToken(): Promise<string | null> {
  try {
    memoryToken = await SecureStore.getItemAsync(TOKEN_KEY);
  } catch {
    memoryToken = null;
  }
  return memoryToken;
}

export async function setToken(token: string | null): Promise<void> {
  memoryToken = token;
  try {
    if (token) await SecureStore.setItemAsync(TOKEN_KEY, token);
    else await SecureStore.deleteItemAsync(TOKEN_KEY);
  } catch {
    /* secure storage unavailable (e.g. web) - keep the in-memory token */
  }
}

export const getToken = () => memoryToken;

export class ApiClientError extends Error {
  constructor(readonly status: number, readonly code: string, message: string, readonly details?: unknown) {
    super(message);
    this.name = "ApiClientError";
  }
}

interface Opts {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: unknown;
  auth?: boolean;
}

async function request<T>(path: string, { method = "GET", body, auth = true }: Opts = {}): Promise<T> {
  const headers: Record<string, string> = {};
  if (body !== undefined) headers["content-type"] = "application/json";
  if (auth && memoryToken) headers.authorization = `Bearer ${memoryToken}`;

  let res: Response;
  try {
    res = await fetch(`${BASE}${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  } catch {
    throw new ApiClientError(0, "network_error", "Cannot reach the server. Check that the API is running and reachable.");
  }
  if (res.status === 204) return undefined as T;
  const text = await res.text();
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    /* non-JSON error body */
  }
  if (!res.ok) {
    const err = (data as { error?: { code: string; message: string; details?: unknown } } | null)?.error;
    throw new ApiClientError(res.status, err?.code ?? "error", err?.message ?? "Request failed", err?.details);
  }
  return data as T;
}

export interface TransactionsPage {
  items: Transaction[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface QuickAddInput {
  occurredAt: string;
  amountMinor: number;
  direction: TransactionDirection;
  description: string;
  category: string;
  tag: TransactionTag | null;
  clientRef: string;
}

export interface SignupInput {
  email: string;
  password: string;
  displayName: string;
  profileType: string;
  acceptedTermsVersion: string;
  acceptedPrivacyNoticeVersion: string;
}

export const api = {
  auth: {
    signup: (body: SignupInput) =>
      request<AuthResponse>("/auth/signup", { method: "POST", body, auth: false }),
    login: (body: { email: string; password: string }) =>
      request<AuthResponse>("/auth/login", { method: "POST", body, auth: false }),
    logout: () => request<{ ok: boolean }>("/auth/logout", { method: "POST" }),
    demoLogin: () => request<AuthResponse>("/dev/demo-login", { method: "POST", body: {}, auth: false }),
  },
  me: {
    get: () => request<SessionUser>("/me"),
    updatePreferences: (body: Partial<Pick<UserPreferences, "displayName" | "profileType" | "tone" | "language">>) =>
      request<UserPreferences>("/me/preferences", { method: "PATCH", body }),
  },
  profile: {
    get: () => request<FinancialTwinResponse>("/financial-profile"),
    update: (body: Record<string, unknown>) =>
      request<{ dataVersion: number; completeness: number; onboarded: boolean }>("/financial-profile", { method: "PUT", body }),
  },
  dashboard: { get: () => request<DashboardResponse>("/dashboard") },
  transactions: {
    list: (p: { page?: number; pageSize?: number; category?: string; importBatchId?: string } = {}) => {
      const q = new URLSearchParams();
      if (p.page) q.set("page", String(p.page));
      if (p.pageSize) q.set("pageSize", String(p.pageSize));
      if (p.category) q.set("category", p.category);
      if (p.importBatchId) q.set("importBatchId", p.importBatchId);
      const qs = q.toString();
      return request<TransactionsPage>(`/transactions${qs ? `?${qs}` : ""}`);
    },
    create: (body: QuickAddInput) =>
      request<{ transaction: Transaction; duplicate: boolean }>("/transactions", { method: "POST", body: { ...body, currency: "INR" } }),
    update: (id: string, body: { category?: string; description?: string; tag?: TransactionTag | null; reviewStatus?: Transaction["reviewStatus"] }) =>
      request<Transaction>(`/transactions/${id}`, { method: "PATCH", body }),
    remove: (id: string) => request<void>(`/transactions/${id}`, { method: "DELETE" }),
  },
  plan: {
    today: (date: string) => request<PlanTodayResponse>(`/plan/today?date=${date}`),
    updateSettings: (body: PlanSettings) => request<PlanSettings>("/plan/settings", { method: "PUT", body }),
    simulate: (body: { amountMinor: number; tag?: TransactionTag | null; date: string }) =>
      request<PlanSimulationResponse>("/plan/simulate", { method: "POST", body }),
  },
  imports: {
    list: () => request<{ batches: ImportBatch[] }>("/imports"),
    csv: (body: { consentId: string; fileName: string; content: string; dryRun: boolean }) =>
      request<ImportResult>("/imports/csv", { method: "POST", body }),
    remove: (id: string) => request<{ removedTransactions: number }>(`/imports/${id}`, { method: "DELETE" }),
  },
  dataConsents: {
    list: () => request<{ consents: DataConsent[] }>("/data-consents"),
    create: () => request<ConsentRequestResult>("/data-consents", { method: "POST", body: {} }),
    approve: (id: string) => request<DataConsent>(`/data-consents/${id}/approve`, { method: "POST", body: {} }),
    reject: (id: string) => request<DataConsent>(`/data-consents/${id}/reject`, { method: "POST", body: {} }),
    revoke: (id: string) => request<DataConsent>(`/data-consents/${id}/revoke`, { method: "POST", body: {} }),
  },
  legal: {
    documents: () => request<{ documents: LegalDocument[] }>("/legal/documents", { auth: false }),
    status: () => request<{ acceptances: LegalAcceptance[]; outdated: LegalDocumentKind[] }>("/legal/status"),
    accept: (document: LegalDocumentKind, version: string) =>
      request<LegalAcceptance>("/legal/accept", { method: "POST", body: { document, version } }),
  },
  decisions: {
    list: () => request<{ decisions: DecisionResult[] }>("/decisions"),
    create: (body: { type: string; params: Record<string, unknown>; question?: string }) =>
      request<DecisionResult>("/decisions", { method: "POST", body }),
  },
  chat: { send: (message: string) => request<ChatResponse>("/chat", { method: "POST", body: { message } }) },
  privacy: {
    consents: () => request<{ consents: Array<{ id: string; purpose: string; grantedAt: string; revokedAt: string | null }> }>("/privacy/consents"),
    revoke: (id: string) => request<unknown>(`/privacy/consents/${id}/revoke`, { method: "POST" }),
    deleteAccount: () => request<{ deleted: boolean }>("/privacy/account", { method: "DELETE", body: { confirm: "DELETE" } }),
  },
};
