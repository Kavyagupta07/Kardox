import type {
  ConsentRequestInput,
  ConsentRequestResult,
  ConsentStatusResult,
  DataConsent,
  FinancialDataProvider,
  FinancialDataRequest,
  FinancialDataResult,
} from "@afi/shared-types";
import { ApiError } from "../lib/errors.js";
import { newId } from "../lib/ids.js";
import { authorizeFetch, ConsentInactiveError, expireIfDue } from "../services/consent.js";
import type { Store } from "../store/store.js";
import { CsvFormatError, parseStatementCsv } from "./statementCsv.js";

export const MANUAL_CSV_RECIPIENT = "Money & Maps (this app). No third party receives the data.";

/**
 * V1 implementation of FinancialDataProvider (CONS-2). Data arrives as a file
 * the user uploads; consent is approved in-app. An AA adapter will implement
 * the same interface and translate to the ReBIT spec version it supports.
 */
export class ManualCsvProvider implements FinancialDataProvider {
  readonly kind = "manual_csv" as const;

  constructor(
    private readonly store: Store,
    private readonly clock: () => Date = () => new Date(),
  ) {}

  async createConsentRequest(input: ConsentRequestInput): Promise<ConsentRequestResult> {
    const now = this.clock();
    const at = now.toISOString();
    const consent: DataConsent = {
      id: newId("dcon"),
      userId: input.userId,
      provider: this.kind,
      consentHandle: null,
      artefactRef: null,
      purpose: input.purpose,
      dataTypes: input.dataTypes,
      dataFrom: input.dataFrom,
      dataTo: input.dataTo,
      frequency: input.frequency,
      recipient: MANUAL_CSV_RECIPIENT,
      status: "pending",
      createdAt: at,
      validUntil: new Date(now.getTime() + input.validityDays * 86_400_000).toISOString(),
      activatedAt: null,
      revokedAt: null,
      expiredAt: null,
      events: [{ at, type: "requested", from: null, to: "pending", ref: null }],
    };
    this.store.update((db) => {
      db.dataConsents.push(consent);
    });
    return { consent, approvalUrl: null };
  }

  async getConsentStatus(consentId: string): Promise<ConsentStatusResult> {
    const now = this.clock().toISOString();
    const status = this.store.update((db) => {
      const consent = db.dataConsents.find((c) => c.id === consentId);
      if (!consent) return null;
      expireIfDue(consent, now);
      return consent.status;
    });
    if (!status) throw ApiError.notFound("Consent not found");
    return { consentId, status };
  }

  async fetchFinancialInformation(input: FinancialDataRequest): Promise<FinancialDataResult> {
    const now = this.clock().toISOString();
    const decision = this.store.update((db) => {
      const consent = db.dataConsents.find((c) => c.id === input.consentId && c.userId === input.userId);
      if (!consent) return null;
      return authorizeFetch(consent, now, input.upload ? "upload" : null);
    });
    if (!decision) throw ApiError.notFound("Consent not found");
    if (!decision.allowed) throw new ConsentInactiveError(decision.status);
    if (!input.upload) throw ApiError.badRequest("The manual/CSV provider needs an uploaded file.");

    try {
      const parsed = parseStatementCsv(input.upload.fileName, input.upload.content);
      return { records: parsed.records, rowErrors: parsed.rowErrors, rawPayload: input.upload.content };
    } catch (err) {
      if (err instanceof CsvFormatError) throw new ApiError(422, "invalid_file", err.message);
      throw err;
    }
  }
}
