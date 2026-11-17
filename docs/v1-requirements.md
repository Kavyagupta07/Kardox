# V1 requirements traceability

Maps each requirement in the Money & Maps Engineering Brief V1 (section 4) to where it is built and which test proves it. Mobile is the primary client; the web app is kept compiling.

Run everything with `npm test` (root) and `cd mobile && npx tsc --noEmit`.

## 4.1 Data and engine

| ID | Level | Where | Proof |
| --- | --- | --- | --- |
| DATA-1 | MUST | Integer paise in `shared-types`, `assertPaise`/`splitEvenly` in `plan-engine/src/money.ts`, string-based parsing in `statementCsv.ts` and mobile `toPaise` | `plan.test.ts` "integer money helpers" (property test), `v1.test.ts` "parses money into exact integer paise", "rejects fractional or negative money", "schema.sql has no floating-point money columns" |
| DATA-2 | MUST | `apps/api/src/services/ingestion.ts` is the only writer. Manual (`routes/transactions.ts`), CSV (`services/imports.ts`) and seed all call `ingestTransactions` | `v1.test.ts` "same normalized record shape", "no route writes transactions except through the ingestion service" |
| DATA-3 | MUST | `dedupeKeyFor` and `UNIQUE (user_id, dedupe_key)` in `database/schema.sql` | `v1.test.ts` "importing the same file twice does not create duplicates, even renamed" |
| DATA-4 | MUST | `source`, `sourceRef`, `importBatchId`, `sourcePayloadRef` on every transaction. `DELETE /imports/:id` | `v1.test.ts` "deleting an import batch removes its transactions and raw payload" |
| ENG-1 | MUST | `packages/plan-engine`: no clock, I/O or network | `plan.test.ts` "is deterministic and independent of transaction order", plus a test for every rule branch |
| ENG-2 | MUST | `DailyPlan.trace`, `explainPlanChange`. Mobile `app/plan.tsx` renders "Why did my limit change?" from the trace alone | `plan.test.ts` "returns a trace…", "effects sum exactly to the delta" |
| ENG-3 | SHOULD | `docs/financial-models/daily-plan.md`. Exception rule PE-EXC-1 | `plan.test.ts` "exception spending comes out of unsaved savings first". Sign-off pending (D4) |

## 4.2 Consent and provider readiness

| ID | Level | Where | Proof |
| --- | --- | --- | --- |
| CONS-1 | MUST | `CONSENT_TRANSITIONS` (shared-types), `transitionConsent` (`services/consent.ts`), `data_consents` and `data_consent_events` tables | `v1.test.ts` "allows exactly the transitions in the brief and throws on the rest", "returns 409 for illegal transitions" |
| CONS-2 | MUST | `FinancialDataProvider` interface, `ManualCsvProvider`, `providers/index.ts` registry | Routes and services import only the interface and registry |
| CONS-3 | MUST | Separate `legalAcceptances`, `consents` (processing purposes) and `dataConsents`. Separate screens: mobile `legal.tsx`, `privacy.tsx`, `consents.tsx`, the import consent gate. Separate audit actions | `v1.test.ts` "stores acceptances, purposes and data consents in separate tables with their own audit events" |
| CONS-4 | MUST | `authorizeFetch` in `ManualCsvProvider.fetchFinancialInformation` | `v1.test.ts` "rejects and audits a fetch after revoke", "…after expiry", "blocks imports on a pending consent" |
| AA-1..3 | LATER | Not built (D2, D3) | n/a |

## 4.3 Security and privacy

| ID | Level | Where | Proof |
| --- | --- | --- | --- |
| SEC-1 | MUST | Raw uploads sealed with AES-256-GCM (`lib/payloadVault.ts`). TLS and DB encryption are infrastructure, see `database/schema.sql` notes | Needs infra config and a pre-beta scan. Not provable in this repo |
| SEC-2 | MUST | Ownership always from the session (`middleware/auth.ts`). Every query is user-scoped. RLS policies in SQL | `v1.test.ts` "user B cannot read or write user A's records through any route" |
| SEC-3 | MUST | Engine errors carry no values. Audit rows carry ids only. CSV row errors never echo cells | `v1.test.ts` "never writes descriptions, amounts or file contents to logs or the audit trail". CI secret scanning still to add |
| SEC-4 | MUST | `PAYLOAD_ENCRYPTION_KEY` from env, required in production. Mobile reads only `EXPO_PUBLIC_API_URL` | Repo scan and bundle check still to add to CI |
| SEC-5 | MUST | Zod limits in `validation/src/v1.ts` (512 KB, `.csv` only, no path separators, 5,000 rows), binary sniffing in `lib/csv.ts`, 1 MB JSON limit, rate limit on imports | `v1.test.ts` "rejects oversized, wrong-type, binary and malformed files with safe errors" |
| SEC-6 | MUST | `audit()` for sign-in (ok and denied), logout, imports, consent events, exports and deletions | `v1.test.ts` log hygiene test checks the audit actions |
| PRIV-1 | MUST | `legal/documents.ts` (versioned), `GET /legal/documents`, signup requires both versions. Mobile sign-up has two separate checkboxes linking to the notices | `v1.test.ts` "serves versioned notices publicly and requires both at sign-up" |
| PRIV-2 | MUST | `services/accountDeletion.ts`, `DELETE /privacy/account`. Mobile Security & Privacy screen | `v1.test.ts` "removes source payloads, normalized records and derived data…" |
| PRIV-3 | SHOULD | `services/retention.ts`, scheduled hourly from `server.ts` | `v1.test.ts` "removes payloads past retention and audits the removal" |

## Not done / needs someone else

- Finance-advisor review of the formula (D4) and counsel on retention (D5) and notice wording.
- CI: secret scanning, a bundle scan for keys, and the TLS/encryption-at-rest infrastructure check (SEC-1, SEC-3, SEC-4).
- Postgres repository: the API still uses the JSON file store. `database/schema.sql` is the target and mirrors the store.
