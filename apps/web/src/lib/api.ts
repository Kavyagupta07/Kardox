import type {
  AuthResponse,
  ChatResponse,
  DashboardResponse,
  DecisionResult,
  FinancialTwinResponse,
  SessionUser,
  Transaction,
  UserPreferences,
} from "@afi/shared-types";

const BASE = `${import.meta.env.VITE_API_URL ?? ""}/api/v1`;
const TOKEN_KEY = "kardox.token";

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}
export function setToken(token: string | null): void {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

export class ApiClientError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: unknown;
  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = "ApiClientError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

interface RequestOptions {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: unknown;
  auth?: boolean;
}

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { method = "GET", body, auth = true } = options;
  const headers: Record<string, string> = {};
  if (body !== undefined) headers["content-type"] = "application/json";
  if (auth) {
    const token = getToken();
    if (token) headers["authorization"] = `Bearer ${token}`;
  }

  let res: Response;
  try {
    res = await fetch(`${BASE}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiClientError(0, "network_error", "Cannot reach the server. Is the API running?");
  }

  if (res.status === 204) return undefined as T;

  const text = await res.text();
  const data = text ? (JSON.parse(text) as unknown) : null;

  if (!res.ok) {
    const err = (data as { error?: { code: string; message: string; details?: unknown } }).error;
    throw new ApiClientError(
      res.status,
      err?.code ?? "error",
      err?.message ?? "Request failed",
      err?.details,
    );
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

export const api = {
  legal: {
    documents: () => request<{ documents: Array<{ kind: string; version: string; title: string }> }>("/legal/documents", { auth: false }),
  },
  auth: {
    signup: (body: { email: string; password: string; displayName: string; profileType: string; acceptedTermsVersion: string; acceptedPrivacyNoticeVersion: string }) =>
      request<AuthResponse & { devVerificationToken?: string }>("/auth/signup", { method: "POST", body, auth: false }),
    login: (body: { email: string; password: string }) =>
      request<AuthResponse>("/auth/login", { method: "POST", body, auth: false }),
    logout: () => request<{ ok: boolean }>("/auth/logout", { method: "POST" }),
    verifyEmail: (token: string) =>
      request<{ verified: boolean }>("/auth/verify-email", { method: "POST", body: { token }, auth: false }),
    resend: () => request<{ sent: boolean; devVerificationToken?: string }>("/auth/resend-verification", { method: "POST" }),
    demoLogin: () =>
      request<AuthResponse & { credentials: { email: string; password: string } }>("/dev/demo-login", {
        method: "POST",
        body: {},
        auth: false,
      }),
  },
  me: {
    get: () => request<SessionUser>("/me"),
    updatePreferences: (body: Partial<Pick<UserPreferences, "displayName" | "profileType" | "tone" | "language">>) =>
      request<UserPreferences>("/me/preferences", { method: "PATCH", body }),
  },
  profile: {
    get: () => request<FinancialTwinResponse>("/financial-profile"),
    update: (body: Record<string, unknown>) =>
      request<{ dataVersion: number; completeness: number; lastCalculatedAt: string; onboarded: boolean }>(
        "/financial-profile",
        { method: "PUT", body },
      ),
  },
  dashboard: {
    get: () => request<DashboardResponse>("/dashboard"),
  },
  transactions: {
    list: (params: { page?: number; pageSize?: number; category?: string } = {}) => {
      const q = new URLSearchParams();
      if (params.page) q.set("page", String(params.page));
      if (params.pageSize) q.set("pageSize", String(params.pageSize));
      if (params.category) q.set("category", params.category);
      const qs = q.toString();
      return request<TransactionsPage>(`/transactions${qs ? `?${qs}` : ""}`);
    },
    categories: () => request<{ categories: string[] }>("/transactions/categories"),
    create: (body: { occurredAt: string; description: string; amountMinor: number; direction: "credit" | "debit"; currency: "INR"; category: string }) =>
      request<{ transaction: Transaction; duplicate: boolean }>("/transactions", { method: "POST", body }),
    update: (id: string, body: { category?: string; description?: string; reviewStatus?: string }) =>
      request<Transaction>(`/transactions/${id}`, { method: "PATCH", body }),
    remove: (id: string) => request<void>(`/transactions/${id}`, { method: "DELETE" }),
  },
  decisions: {
    list: () => request<{ decisions: DecisionResult[] }>("/decisions"),
    create: (body: { type: string; params: Record<string, unknown>; question?: string }) =>
      request<DecisionResult>("/decisions", { method: "POST", body }),
    get: (id: string) => request<DecisionResult>(`/decisions/${id}`),
    recalculate: (id: string, params?: Record<string, unknown>) =>
      request<DecisionResult>(`/decisions/${id}/recalculate`, { method: "POST", body: { params } }),
  },
  chat: {
    send: (message: string) => request<ChatResponse>("/chat", { method: "POST", body: { message } }),
  },
  privacy: {
    consents: () => request<{ consents: Array<{ id: string; purpose: string; grantedAt: string; revokedAt: string | null }> }>("/privacy/consents"),
    revoke: (id: string) => request<unknown>(`/privacy/consents/${id}/revoke`, { method: "POST" }),
    deletionRequest: () => request<{ id: string; status: string; message: string }>("/privacy/deletion-request", { method: "POST", body: {} }),
    exportUrl: () => `${BASE}/privacy/export`,
  },
};
