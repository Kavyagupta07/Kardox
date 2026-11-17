import type { Transaction } from "./domain.js";

/**
 * Internal data-connection consent lifecycle (brief section 5). This is NOT
 * the official RBI / ReBIT definition; a provider adapter translates to the
 * exact specification version that provider supports.
 */
export type ConsentStatus = "pending" | "active" | "rejected" | "revoked" | "expired" | "failed";

export const CONSENT_TRANSITIONS: Readonly<Record<ConsentStatus, readonly ConsentStatus[]>> = {
  pending: ["active", "rejected", "failed"],
  active: ["revoked", "expired"],
  rejected: [],
  revoked: [],
  expired: [],
  failed: [],
};

export type ConsentDataType = "transactions" | "balances" | "statements";

export type ConsentProviderKind = "manual_csv" | "aa";

export interface ConsentEvent {
  at: string;
  type: "requested" | "status_changed" | "fetch" | "fetch_denied";
  from: ConsentStatus | null;
  to: ConsentStatus | null;
  /** Never a payload. Batch id, reason code or similar. */
  ref: string | null;
}

export interface DataConsent {
  id: string;
  userId: string;
  provider: ConsentProviderKind;
  /** Provider-side references; null for the manual/CSV provider. */
  consentHandle: string | null;
  artefactRef: string | null;
  purpose: string;
  dataTypes: ConsentDataType[];
  /** Range of data the consent covers. */
  dataFrom: string;
  dataTo: string;
  frequency: "one_time" | "on_demand" | "periodic";
  /** Entity receiving the data (the FIU role, for AA). */
  recipient: string;
  status: ConsentStatus;
  createdAt: string;
  validUntil: string;
  activatedAt: string | null;
  revokedAt: string | null;
  expiredAt: string | null;
  events: ConsentEvent[];
}

export interface ConsentRequestInput {
  userId: string;
  purpose: string;
  dataTypes: ConsentDataType[];
  dataFrom: string;
  dataTo: string;
  frequency: DataConsent["frequency"];
  validityDays: number;
}

export interface ConsentRequestResult {
  consent: DataConsent;
  /** For AA: a redirect URL to the AA app. Manual/CSV approves in-app. */
  approvalUrl: string | null;
}

export interface ConsentStatusResult {
  consentId: string;
  status: ConsentStatus;
}

export interface FinancialDataRequest {
  userId: string;
  consentId: string;
  /** Manual/CSV: the uploaded file. AA: unused (data comes from the provider). */
  upload?: { fileName: string; content: string };
}

export interface NormalizedRecordInput {
  occurredAt: string;
  amountMinor: number;
  direction: Transaction["direction"];
  description: string;
  category: string;
  tag: Transaction["tag"];
  sourceRef: string | null;
  /** Identical rows inside one file get distinct occurrence indexes so they survive dedupe. */
  occurrence: number;
}

export interface FinancialDataResult {
  records: NormalizedRecordInput[];
  rowErrors: { row: number; message: string }[];
  /** Raw payload to keep in the restricted store; never logged. */
  rawPayload: string;
}

/** Brief CONS-2: engine and routes depend only on this. */
export interface FinancialDataProvider {
  readonly kind: ConsentProviderKind;
  createConsentRequest(input: ConsentRequestInput): Promise<ConsentRequestResult>;
  getConsentStatus(consentId: string): Promise<ConsentStatusResult>;
  fetchFinancialInformation(input: FinancialDataRequest): Promise<FinancialDataResult>;
}

export type LegalDocumentKind = "terms" | "privacy_notice";

export interface LegalAcceptance {
  id: string;
  userId: string;
  document: LegalDocumentKind;
  version: string;
  acceptedAt: string;
}

export interface LegalDocument {
  kind: LegalDocumentKind;
  version: string;
  title: string;
  sections: { heading: string; body: string }[];
}

export interface ImportBatch {
  id: string;
  userId: string;
  source: "csv";
  fileName: string;
  consentId: string;
  createdAt: string;
  rowCount: number;
  importedCount: number;
  duplicateCount: number;
  errorCount: number;
  sourcePayloadRef: string | null;
  status: "completed" | "deleted";
}

export interface ImportResult {
  dryRun: boolean;
  batch: ImportBatch | null;
  rowCount: number;
  importedCount: number;
  duplicateCount: number;
  errorCount: number;
  rowErrors: { row: number; message: string }[];
  preview: Pick<Transaction, "occurredAt" | "amountMinor" | "direction" | "description" | "category">[];
}
