import { CONSENT_TRANSITIONS, type ConsentStatus, type DataConsent } from "@afi/shared-types";
import { ApiError } from "../lib/errors.js";

export class IllegalConsentTransition extends Error {
  constructor(readonly from: ConsentStatus, readonly to: ConsentStatus) {
    super(`Consent cannot move from "${from}" to "${to}"`);
    this.name = "IllegalConsentTransition";
  }
}

export function canTransition(from: ConsentStatus, to: ConsentStatus): boolean {
  return CONSENT_TRANSITIONS[from].includes(to);
}

/**
 * The only way a consent's status changes (CONS-1). Illegal transitions
 * throw; every legal one appends an event, so history is never lost.
 */
export function transitionConsent(consent: DataConsent, to: ConsentStatus, at: string, ref: string | null = null): DataConsent {
  const from = consent.status;
  if (!canTransition(from, to)) throw new IllegalConsentTransition(from, to);
  consent.status = to;
  if (to === "active") consent.activatedAt = at;
  if (to === "revoked") consent.revokedAt = at;
  if (to === "expired") consent.expiredAt = at;
  consent.events.push({ at, type: "status_changed", from, to, ref });
  return consent;
}

/** Lazily moves an active consent past its validity to "expired". Returns true when it changed. */
export function expireIfDue(consent: DataConsent, now: string): boolean {
  if (consent.status === "active" && consent.validUntil <= now) {
    transitionConsent(consent, "expired", now, "validity_elapsed");
    return true;
  }
  return false;
}

export class ConsentInactiveError extends ApiError {
  constructor(status: ConsentStatus) {
    super(
      403,
      "consent_inactive",
      status === "pending"
        ? "Approve the data consent before importing."
        : `This data consent is ${status}. Create a new consent to import again.`,
    );
  }
}

/**
 * CONS-4: a fetch is only allowed against an active, unexpired consent.
 * Records a fetch or fetch_denied event either way; callers audit.
 */
export function authorizeFetch(consent: DataConsent, now: string, ref: string | null): { allowed: true } | { allowed: false; status: ConsentStatus } {
  expireIfDue(consent, now);
  if (consent.status !== "active") {
    consent.events.push({ at: now, type: "fetch_denied", from: consent.status, to: null, ref: `status:${consent.status}` });
    return { allowed: false, status: consent.status };
  }
  consent.events.push({ at: now, type: "fetch", from: null, to: null, ref });
  return { allowed: true };
}
