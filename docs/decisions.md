# Open decisions (Engineering Brief V1, section 8)

Owner for every decision: **Kavya Kumari Gupta (founder)**. Recorded 2026-11-14. Update the status and date when one closes.

| ID | Decision | Blocks | Status | What V1 does in the meantime |
| --- | --- | --- | --- | --- |
| D1 | Transaction capture in V1: manual only, or manual plus CSV/PDF import | Import module scope | Open | Built manual quick-add first, then CSV, as the brief suggests. PDF parsing is not built. CSV can be switched off by not registering the `manual_csv` provider. |
| D2 | AA provider shortlist and written pricing (Finvu, OneMoney, Setu, FinBox) | AA-1 adapter | Open | No AA code. `FinancialDataProvider` interface and provider registry are ready for an adapter. |
| D3 | FIU eligibility and partner structure, confirmed by provider and counsel | Any production AA use | Open | Nothing is built around borrowing a licence. Consent records name the recipient as this app only. |
| D4 | Final financial formulas and rounding rules, reviewed by a finance advisor | ENG-3 sign-off | Open | Draft formula in `docs/financial-models/daily-plan.md`, with questions for the reviewer. Every plan's assumptions say review is pending. |
| D5 | Retention periods for source payloads and deleted accounts, confirmed with counsel | PRIV-2, PRIV-3 | Open | Raw uploads kept 30 days (`PAYLOAD_RETENTION_DAYS`). Account deletion is immediate and full. Audit rows keep only opaque ids. |

## Engineering decisions taken while building (for review)

- **Exception rule (PE-EXC-1).** One-off spending draws from unsaved savings first. Alternatives are listed in the formula doc.
- **Dedupe key.** For statement sources: date, amount, direction, normalized description, and an occurrence index within the file. Two identical rows in one file are both kept; re-importing, even under another file name, adds nothing. For manual entries the key is the client's idempotency key, because two identical coffees on one day are legitimate.
- **Cross-source overlap.** A CSV row that matches an existing manual entry (same date, amount and direction) is imported but flagged `needs_review`. It is not silently dropped.
- **Soft delete for single transactions.** The dedupe key is kept, so a deleted row does not come back on re-import. Deleting an import batch or the account is a hard delete.
- **Consent approval for manual/CSV.** Approved in-app. AA consents will be approved through the provider's flow and callback (AA-2), which is why `approve` refuses non-CSV providers.
