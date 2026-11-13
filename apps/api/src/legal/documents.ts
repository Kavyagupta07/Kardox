import type { LegalDocument, LegalDocumentKind } from "@afi/shared-types";
import { config } from "../config.js";

/**
 * Versioned notices (PRIV-1). Bump the version whenever the text changes in
 * substance; users are then asked to accept again. Placeholder wording for
 * engineering; final text needs legal review (DPDP Act 2023 and Rules).
 */
export const TERMS: LegalDocument = {
  kind: "terms",
  version: "2026-11-14",
  title: "Terms of Service",
  sections: [
    {
      heading: "What the app does",
      body: "Money & Maps helps you track credits, debits and savings and shows an explainable daily spending plan. It does not move money, lend, sell insurance or execute investments.",
    },
    {
      heading: "Not financial advice",
      body: "Plans and simulations are calculated from the data you provide using published formulas. They are estimates to help you decide, not personalised investment advice.",
    },
    {
      heading: "Your responsibilities",
      body: "Keep your sign-in details private and enter information you have the right to share. You can stop using the app and delete your account at any time.",
    },
  ],
};

export const PRIVACY_NOTICE: LegalDocument = {
  kind: "privacy_notice",
  version: "2026-11-14",
  title: "Privacy Notice",
  sections: [
    {
      heading: "What we collect",
      body: "Your email, name and profile type; the income, commitments, savings targets and goals you enter; transactions you add by hand or import from a CSV statement; and a security log of sign-ins, imports, consent changes, exports and deletions.",
    },
    {
      heading: "Why we collect it",
      body: "To calculate your daily safe-to-spend amount, explain how it changes, track goals and answer the questions you ask. We do not sell your data or use it for advertising.",
    },
    {
      heading: "How long we keep it",
      body: `Raw uploaded files are encrypted and deleted automatically after ${config.payloadRetentionDays} days. Your transactions and profile are kept until you delete them or your account. Security logs keep only who did what and when, never amounts or descriptions. Retention periods are pending legal confirmation.`,
    },
    {
      heading: "Bank data",
      body: "Accepting this notice does not let us connect to your bank. Importing statements needs a separate data consent that you can revoke at any time. We never ask for or store bank passwords.",
    },
    {
      heading: "Your rights",
      body: "You can export your data, correct it, revoke consents and delete your account from Settings > Security & Privacy. Deletion removes your transactions, imports, uploaded files and calculations.",
    },
  ],
};

export const LEGAL_DOCUMENTS: Record<LegalDocumentKind, LegalDocument> = {
  terms: TERMS,
  privacy_notice: PRIVACY_NOTICE,
};

/** Purpose text shown on the data-connection consent screen (separate from the notice). */
export const STATEMENT_IMPORT_PURPOSE =
  "Read the transactions in bank statements you upload, to build and explain your daily spending plan.";
