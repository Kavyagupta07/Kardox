import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import request from "supertest";
import { CONSENT_TRANSITIONS, type ConsentStatus, type DataConsent } from "@afi/shared-types";
import { createApp } from "../src/app.js";
import { Store } from "../src/store/store.js";
import { migrate } from "../src/store/migrate.js";
import { clearRateLimits } from "../src/middleware/rateLimit.js";
import { canTransition, IllegalConsentTransition, transitionConsent } from "../src/services/consent.js";
import { purgeExpiredPayloads } from "../src/services/retention.js";
import { parseAmountToPaise, parseStatementDate } from "../src/providers/statementCsv.js";
import { unseal } from "../src/lib/payloadVault.js";

const R = 100;
const LEGAL = { acceptedTermsVersion: "2026-11-14", acceptedPrivacyNoticeVersion: "2026-11-14" };
const TODAY = new Date().toISOString().slice(0, 10);
const THIS_MONTH = TODAY.slice(0, 7);
const d = (day: number) => `${THIS_MONTH}-${String(Math.min(day, Number(TODAY.slice(8, 10)))).padStart(2, "0")}`;

const STATEMENT = [
  "Date,Narration,Withdrawal Amt,Deposit Amt",
  `${d(1)},SALARY ACME LTD,,"52,000.00"`,
  `${d(1)},UPI-SWIGGY BANGALORE,"1,234.50",`,
  `${d(1)},UPI-SWIGGY BANGALORE,"1,234.50",`,
  `${d(1)},RENT TO LANDLORD,"18,000.00",`,
  `${d(1)},=HYPERLINK("http://x"),99.00,`,
  `not-a-date,BROKEN ROW,10.00,`,
].join("\n");

function freshApp() {
  const store = new Store(null);
  return { app: createApp(store), store };
}

async function signup(app: ReturnType<typeof createApp>, email: string) {
  const res = await request(app)
    .post("/api/v1/auth/signup")
    .send({ email, password: "supersecret1", displayName: "Tester", profileType: "salaried", ...LEGAL });
  expect(res.status).toBe(201);
  return { auth: { authorization: `Bearer ${res.body.token as string}` }, userId: res.body.user.id as string };
}

async function activeConsent(app: ReturnType<typeof createApp>, auth: Record<string, string>): Promise<string> {
  const created = await request(app).post("/api/v1/data-consents").set(auth).send({});
  expect(created.status).toBe(201);
  expect(created.body.consent.status).toBe("pending");
  const approved = await request(app).post(`/api/v1/data-consents/${created.body.consent.id}/approve`).set(auth).send({});
  expect(approved.status).toBe(200);
  expect(approved.body.status).toBe("active");
  return created.body.consent.id as string;
}

const importCsv = (app: ReturnType<typeof createApp>, auth: Record<string, string>, body: Record<string, unknown>) =>
  request(app).post("/api/v1/imports/csv").set(auth).send({ fileName: "statement.csv", content: STATEMENT, ...body });

beforeEach(() => clearRateLimits());

describe("CSV parsing helpers", () => {
  it("parses money into exact integer paise without floats (DATA-1)", () => {
    expect(parseAmountToPaise("1,234.50")).toBe(123_450);
    expect(parseAmountToPaise("₹ 0.1")).toBe(10);
    expect(parseAmountToPaise("(500)")).toBe(-50_000);
    expect(parseAmountToPaise("250.00 Dr")).toBe(-25_000);
    expect(parseAmountToPaise("-75")).toBe(-7_500);
    expect(parseAmountToPaise("12.345")).toBeNull();
    expect(parseAmountToPaise("abc")).toBeNull();
  });

  it("parses Indian statement dates and rejects impossible ones", () => {
    expect(parseStatementDate("2026-11-05")).toBe("2026-11-05");
    expect(parseStatementDate("05/11/2026")).toBe("2026-11-05");
    expect(parseStatementDate("05-11-26")).toBe("2026-11-05");
    expect(parseStatementDate("05-Nov-2026")).toBe("2026-11-05");
    expect(parseStatementDate("5 November 2026")).toBe("2026-11-05");
    expect(parseStatementDate("31/02/2026")).toBeNull();
    expect(parseStatementDate("tomorrow")).toBeNull();
  });
});

describe("ingestion, dedupe and provenance (DATA-2, DATA-3, DATA-4)", () => {
  it("manual quick-add and CSV import produce the same normalized record shape", async () => {
    const { app } = freshApp();
    const { auth } = await signup(app, "shape@example.com");
    const manual = await request(app).post("/api/v1/transactions").set(auth).send({
      occurredAt: d(1),
      amountMinor: 250 * R,
      direction: "debit",
      description: "Chai",
      category: "Food",
    });
    expect(manual.status).toBe(201);

    const consentId = await activeConsent(app, auth);
    const imported = await importCsv(app, auth, { consentId });
    expect(imported.status).toBe(201);

    const list = await request(app).get("/api/v1/transactions?pageSize=100").set(auth);
    const manualTxn = list.body.items.find((t: { source: string }) => t.source === "manual");
    const csvTxn = list.body.items.find((t: { source: string }) => t.source === "csv");
    expect(Object.keys(csvTxn).sort()).toEqual(Object.keys(manualTxn).sort());
    expect(Number.isInteger(csvTxn.amountMinor)).toBe(true);
    expect(csvTxn.importBatchId).toBe(imported.body.batch.id);
    expect(csvTxn.sourceRef).toMatch(/^statement\.csv#row\d+$/);
    expect(csvTxn.sourcePayloadRef).toBeTruthy();
  });

  it("no route writes transactions except through the ingestion service", () => {
    const srcDir = resolve(__dirname, "../src");
    const files: string[] = [];
    const walk = (dir: string) => {
      for (const name of readdirSync(dir)) {
        const full = join(dir, name);
        if (statSync(full).isDirectory()) walk(full);
        else if (full.endsWith(".ts")) files.push(full);
      }
    };
    walk(srcDir);
    const writers = files.filter((f) => /transactions\[[^\]]+\]\s*(=(?!=)|\?\?=|!?\.push)/.test(readFileSync(f, "utf8")));
    const allowed = ["ingestion.ts", "imports.ts", "accountDeletion.ts", "migrate.ts"];
    expect(writers.length).toBeGreaterThan(0);
    for (const f of writers) expect(allowed).toContain(f.split(/[\\/]/).pop());
  });

  it("importing the same file twice does not create duplicates, even renamed", async () => {
    const { app } = freshApp();
    const { auth } = await signup(app, "dedupe@example.com");
    const consentId = await activeConsent(app, auth);

    const first = await importCsv(app, auth, { consentId });
    expect(first.status).toBe(201);
    expect(first.body.importedCount).toBe(5); // both identical Swiggy rows are kept
    expect(first.body.errorCount).toBe(1);
    expect(first.body.rowErrors[0]).toEqual({ row: 7, message: "Unrecognised date" });
    const count1 = (await request(app).get("/api/v1/transactions?pageSize=200").set(auth)).body.total;

    const second = await importCsv(app, auth, { consentId });
    expect(second.body.importedCount).toBe(0);
    expect(second.body.duplicateCount).toBe(5);
    const renamed = await importCsv(app, auth, { consentId, fileName: "copy of statement.csv" });
    expect(renamed.body.importedCount).toBe(0);

    const count2 = (await request(app).get("/api/v1/transactions?pageSize=200").set(auth)).body.total;
    expect(count2).toBe(count1);
  });

  it("a dry run previews without writing anything", async () => {
    const { app, store } = freshApp();
    const { auth, userId } = await signup(app, "dry@example.com");
    const consentId = await activeConsent(app, auth);
    const preview = await importCsv(app, auth, { consentId, dryRun: true });
    expect(preview.status).toBe(200);
    expect(preview.body.importedCount).toBe(5);
    expect(preview.body.preview.length).toBeGreaterThan(0);
    expect(store.read().transactions[userId] ?? []).toHaveLength(0);
    expect(store.read().sourcePayloads).toHaveLength(0);
  });

  it("neutralises formula injection and auto-categorises", async () => {
    const { app } = freshApp();
    const { auth } = await signup(app, "cat@example.com");
    const consentId = await activeConsent(app, auth);
    await importCsv(app, auth, { consentId });
    const items = (await request(app).get("/api/v1/transactions?pageSize=100").set(auth)).body.items as Array<{ description: string; category: string; direction: string }>;
    expect(items.some((t) => t.description.startsWith("="))).toBe(false);
    expect(items.find((t) => t.description.includes("SALARY"))).toMatchObject({ direction: "credit", category: "Income" });
    expect(items.find((t) => t.description.includes("SWIGGY"))).toMatchObject({ direction: "debit", category: "Food" });
    expect(items.find((t) => t.description.includes("RENT"))!.category).toBe("Housing");
  });

  it("flags statement rows that match an earlier manual entry for review", async () => {
    const { app } = freshApp();
    const { auth } = await signup(app, "review@example.com");
    await request(app).post("/api/v1/transactions").set(auth).send({ occurredAt: d(1), amountMinor: 18_000 * R, direction: "debit", description: "Rent", category: "Housing" });
    const consentId = await activeConsent(app, auth);
    await importCsv(app, auth, { consentId });
    const flagged = (await request(app).get("/api/v1/transactions?reviewStatus=needs_review").set(auth)).body.items;
    expect(flagged).toHaveLength(1);
    expect(flagged[0].source).toBe("csv");
  });

  it("deleting an import batch removes its transactions and raw payload", async () => {
    const { app, store } = freshApp();
    const { auth, userId } = await signup(app, "batch@example.com");
    const consentId = await activeConsent(app, auth);
    const imported = await importCsv(app, auth, { consentId });
    const batchId = imported.body.batch.id as string;

    const payload = store.read().sourcePayloads.find((p) => p.importBatchId === batchId)!;
    expect(payload.sealed).not.toContain("SWIGGY"); // encrypted at rest
    expect(unseal(payload.sealed)).toBe(STATEMENT);

    const del = await request(app).delete(`/api/v1/imports/${batchId}`).set(auth);
    expect(del.status).toBe(200);
    expect(del.body.removedTransactions).toBe(5);
    expect((store.read().transactions[userId] ?? []).some((t) => t.importBatchId === batchId)).toBe(false);
    expect(store.read().sourcePayloads.some((p) => p.importBatchId === batchId)).toBe(false);
    expect((await request(app).get("/api/v1/imports").set(auth)).body.batches).toHaveLength(0);
  });

  it("a retried quick-add with the same client key is stored once; identical spends without a key are both kept", async () => {
    const { app } = freshApp();
    const { auth } = await signup(app, "idem@example.com");
    const body = { occurredAt: d(1), amountMinor: 30 * R, direction: "debit", description: "Coffee", category: "Food" };
    const a = await request(app).post("/api/v1/transactions").set(auth).send({ ...body, clientRef: "client-abc-123" });
    const b = await request(app).post("/api/v1/transactions").set(auth).send({ ...body, clientRef: "client-abc-123" });
    expect(a.status).toBe(201);
    expect(b.status).toBe(200);
    expect(b.body.duplicate).toBe(true);
    expect(b.body.transaction.id).toBe(a.body.transaction.id);
    await request(app).post("/api/v1/transactions").set(auth).send(body);
    await request(app).post("/api/v1/transactions").set(auth).send(body);
    expect((await request(app).get("/api/v1/transactions").set(auth)).body.total).toBe(3);
  });

  it("rejects fractional or negative money at the boundary (DATA-1)", async () => {
    const { app } = freshApp();
    const { auth } = await signup(app, "float@example.com");
    const base = { occurredAt: d(1), direction: "debit", description: "x", category: "Food" };
    expect((await request(app).post("/api/v1/transactions").set(auth).send({ ...base, amountMinor: 10.5 })).status).toBe(422);
    expect((await request(app).post("/api/v1/transactions").set(auth).send({ ...base, amountMinor: -100 })).status).toBe(422);
  });
});

describe("upload validation (SEC-5)", () => {
  it("rejects oversized, wrong-type, binary and malformed files with safe errors", async () => {
    const { app } = freshApp();
    const { auth } = await signup(app, "upload@example.com");
    const consentId = await activeConsent(app, auth);

    const big = await importCsv(app, auth, { consentId, content: "Date,Description,Amount\n" + "2026-11-01,x,1\n".repeat(40_000) });
    expect(big.status).toBe(422);

    const exe = await importCsv(app, auth, { consentId, fileName: "statement.exe" });
    expect(exe.status).toBe(422);
    const traversal = await importCsv(app, auth, { consentId, fileName: "../../etc/passwd.csv" });
    expect(traversal.status).toBe(422);

    const zip = await importCsv(app, auth, { consentId, content: "PK\u0003\u0004binary" });
    expect(zip.status).toBe(422);
    expect(zip.body.error.code).toBe("invalid_file");

    const noCols = await importCsv(app, auth, { consentId, content: "foo,bar\n1,2" });
    expect(noCols.status).toBe(422);
    expect(noCols.body.error.message).toMatch(/Date column/);

    const tooMany = await importCsv(app, auth, { consentId, content: "Date,Description,Amount\n" + "2026-11-01,x,-1\n".repeat(5001) });
    expect(tooMany.status).toBe(422);
    expect(tooMany.body.error.message).toMatch(/more than 5000 rows/);

    const allBad = await importCsv(app, auth, { consentId, content: "Date,Description,Amount\nbad,x,1\nbad,y,2" });
    expect(allBad.status).toBe(422);
    expect(allBad.body.error.code).toBe("no_valid_rows");
    expect(JSON.stringify(allBad.body)).not.toContain("bad,x");
  });
});

describe("consent state machine and provider (CONS-1, CONS-2, CONS-4)", () => {
  const consent = (status: ConsentStatus): DataConsent => ({
    id: "c1",
    userId: "u1",
    provider: "manual_csv",
    consentHandle: null,
    artefactRef: null,
    purpose: "p",
    dataTypes: ["transactions"],
    dataFrom: "2026-01-01",
    dataTo: "2026-11-01",
    frequency: "on_demand",
    recipient: "r",
    status,
    createdAt: "2026-11-01T00:00:00Z",
    validUntil: "2027-01-01T00:00:00Z",
    activatedAt: null,
    revokedAt: null,
    expiredAt: null,
    events: [],
  });

  it("allows exactly the transitions in the brief and throws on the rest", () => {
    const all: ConsentStatus[] = ["pending", "active", "rejected", "revoked", "expired", "failed"];
    const allowed = new Set(["pending>active", "pending>rejected", "pending>failed", "active>revoked", "active>expired"]);
    for (const from of all) {
      for (const to of all) {
        const ok = allowed.has(`${from}>${to}`);
        expect(canTransition(from, to)).toBe(ok);
        expect(CONSENT_TRANSITIONS[from].includes(to)).toBe(ok);
        const c = consent(from);
        if (ok) {
          transitionConsent(c, to, "2026-11-02T00:00:00Z");
          expect(c.status).toBe(to);
          expect(c.events.at(-1)).toMatchObject({ type: "status_changed", from, to });
        } else {
          expect(() => transitionConsent(c, to, "2026-11-02T00:00:00Z")).toThrow(IllegalConsentTransition);
          expect(c.status).toBe(from);
          expect(c.events).toHaveLength(0);
        }
      }
    }
  });

  it("returns 409 for illegal transitions through the API", async () => {
    const { app } = freshApp();
    const { auth } = await signup(app, "illegal@example.com");
    const consentId = await activeConsent(app, auth);
    const again = await request(app).post(`/api/v1/data-consents/${consentId}/approve`).set(auth).send({});
    expect(again.status).toBe(409);
    expect(again.body.error.code).toBe("illegal_transition");
    await request(app).post(`/api/v1/data-consents/${consentId}/revoke`).set(auth).send({});
    const reApprove = await request(app).post(`/api/v1/data-consents/${consentId}/approve`).set(auth).send({});
    expect(reApprove.status).toBe(409);
  });

  it("blocks imports on a pending consent", async () => {
    const { app } = freshApp();
    const { auth } = await signup(app, "pending@example.com");
    const created = await request(app).post("/api/v1/data-consents").set(auth).send({});
    const res = await importCsv(app, auth, { consentId: created.body.consent.id });
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe("consent_inactive");
  });

  it("rejects and audits a fetch after revoke", async () => {
    const { app, store } = freshApp();
    const { auth, userId } = await signup(app, "revoke@example.com");
    const consentId = await activeConsent(app, auth);
    expect((await importCsv(app, auth, { consentId })).status).toBe(201);

    const revoked = await request(app).post(`/api/v1/data-consents/${consentId}/revoke`).set(auth).send({});
    expect(revoked.body.status).toBe("revoked");

    const blocked = await importCsv(app, auth, { consentId });
    expect(blocked.status).toBe(403);
    expect(blocked.body.error.code).toBe("consent_inactive");

    const row = store.read().dataConsents.find((c) => c.id === consentId)!;
    expect(row.events.map((e) => e.type)).toEqual(["requested", "status_changed", "fetch", "status_changed", "fetch_denied"]);
    expect(row.events[2]!.ref).toMatch(/^imp_/);
    expect(store.read().auditLogs.some((a) => a.actor === userId && a.action === "consent.fetch_denied" && a.result === "denied")).toBe(true);
  });

  it("rejects and audits a fetch after expiry", async () => {
    const { app, store } = freshApp();
    const { auth, userId } = await signup(app, "expiry@example.com");
    const consentId = await activeConsent(app, auth);
    store.update((db) => {
      db.dataConsents.find((c) => c.id === consentId)!.validUntil = "2000-01-01T00:00:00.000Z";
    });
    const blocked = await importCsv(app, auth, { consentId });
    expect(blocked.status).toBe(403);
    const row = store.read().dataConsents.find((c) => c.id === consentId)!;
    expect(row.status).toBe("expired");
    expect(row.expiredAt).toBeTruthy();
    expect(store.read().auditLogs.some((a) => a.actor === userId && a.action === "consent.fetch_denied")).toBe(true);
  });
});

describe("terms, privacy notice and data consent stay separate (CONS-3, PRIV-1)", () => {
  it("serves versioned notices publicly and requires both at sign-up", async () => {
    const { app } = freshApp();
    const docs = await request(app).get("/api/v1/legal/documents");
    expect(docs.status).toBe(200);
    const notice = docs.body.documents.find((x: { kind: string }) => x.kind === "privacy_notice");
    expect(notice.version).toBe(LEGAL.acceptedPrivacyNoticeVersion);
    expect(JSON.stringify(notice.sections)).toMatch(/What we collect.*Why we collect it.*How long we keep it/);

    const missing = await request(app)
      .post("/api/v1/auth/signup")
      .send({ email: "nolegal@example.com", password: "supersecret1", displayName: "N", profileType: "student" });
    expect(missing.status).toBe(422);

    const stale = await request(app)
      .post("/api/v1/auth/signup")
      .send({ email: "stale@example.com", password: "supersecret1", displayName: "N", profileType: "student", ...LEGAL, acceptedTermsVersion: "2020-01-01" });
    expect(stale.status).toBe(409);
    expect(stale.body.error.code).toBe("notice_outdated");
  });

  it("stores acceptances, purposes and data consents in separate tables with their own audit events", async () => {
    const { app, store } = freshApp();
    const { auth, userId } = await signup(app, "separate@example.com");
    const db = store.read();
    expect(db.legalAcceptances.filter((a) => a.userId === userId).map((a) => a.document).sort()).toEqual(["privacy_notice", "terms"]);
    expect(db.legalAcceptances.every((a) => a.acceptedAt)).toBe(true);
    expect(db.dataConsents.filter((c) => c.userId === userId)).toHaveLength(0); // accepting the notice is not bank-data consent

    const status = await request(app).get("/api/v1/legal/status").set(auth);
    expect(status.body.outdated).toEqual([]);

    await activeConsent(app, auth);
    const actions = store.read().auditLogs.filter((a) => a.actor === userId).map((a) => a.action);
    expect(actions).toEqual(expect.arrayContaining(["legal.accept_terms", "legal.accept_privacy_notice", "consent.requested", "consent.active"]));
  });
});

describe("plan endpoints", () => {
  it("returns today's limit with a trace, explains changes and simulates purchases", async () => {
    const { app, store } = freshApp();
    const { auth, userId } = await signup(app, "plan@example.com");
    await request(app).put("/api/v1/financial-profile").set(auth).send({
      income: [{ label: "Salary", type: "salary", amount: 60_000 * R, frequency: "monthly", variability: "fixed", asOf: "2026-10-01" }],
      expenses: [{ label: "Rent", category: "Housing", amount: 20_000 * R, frequency: "monthly", essential: true, asOf: "2026-10-01" }],
    });
    const settings = await request(app).put("/api/v1/plan/settings").set(auth).send({ savingsTargetMinor: 10_000 * R });
    expect(settings.body.savingsTargetMinor).toBe(10_000 * R);

    const first = await request(app).get(`/api/v1/plan/today?date=${TODAY}`).set(auth);
    expect(first.status).toBe(200);
    expect(first.body.plan.trace.formulaId).toBe("PE-DAILY-1");
    expect(first.body.plan.incomeMinor).toBe(60_000 * R);
    expect(first.body.plan.commitmentsMinor).toBe(20_000 * R);
    expect(first.body.plan.dailyLimitMinor % 100).toBe(0);
    expect(first.body.change).toBeNull();

    // Pretend yesterday's snapshot exists, then spend: the change is explained from the traces alone.
    store.update((db) => {
      const snap = db.planSnapshots[userId]![0]!;
      db.planSnapshots[userId]!.unshift({ ...snap, date: `${THIS_MONTH}-00`, dailyLimitMinor: snap.dailyLimitMinor + 50 * R });
    });
    await request(app).post("/api/v1/transactions").set(auth).send({ occurredAt: TODAY, amountMinor: 400 * R, direction: "debit", description: "Lunch", category: "Food" });
    const second = await request(app).get(`/api/v1/plan/today?date=${TODAY}`).set(auth);
    expect(second.body.plan.spentTodayMinor).toBe(400 * R);
    expect(second.body.plan.leftTodayMinor).toBe(second.body.plan.dailyLimitMinor - 400 * R);
    expect(second.body.change).not.toBeNull();
    expect(second.body.change.deltaMinor).toBe(second.body.change.toLimitMinor - second.body.change.fromLimitMinor);

    const sim = await request(app).post("/api/v1/plan/simulate").set(auth).send({ amountMinor: 100 * R, date: TODAY });
    expect(sim.status).toBe(200);
    expect(sim.body.after.leftTodayMinor).toBe(second.body.plan.leftTodayMinor - 100 * R);

    const far = await request(app).get("/api/v1/plan/today?date=2020-01-01").set(auth);
    expect(far.status).toBe(400);
  });
});

describe("per-user authorization (SEC-2)", () => {
  it("user B cannot read or write user A's records through any route", async () => {
    const { app, store } = freshApp();
    const a = await signup(app, "alice@example.com");
    const b = await signup(app, "bob@example.com");

    const consentId = await activeConsent(app, a.auth);
    const imported = await importCsv(app, a.auth, { consentId });
    const batchId = imported.body.batch.id as string;
    const txnId = (await request(app).get("/api/v1/transactions").set(a.auth)).body.items[0].id as string;

    expect((await request(app).get("/api/v1/transactions").set(b.auth)).body.total).toBe(0);
    expect((await request(app).patch(`/api/v1/transactions/${txnId}`).set(b.auth).send({ category: "Hacked" })).status).toBe(404);
    expect((await request(app).delete(`/api/v1/transactions/${txnId}`).set(b.auth)).status).toBe(404);
    expect((await request(app).get("/api/v1/imports").set(b.auth)).body.batches).toHaveLength(0);
    expect((await request(app).delete(`/api/v1/imports/${batchId}`).set(b.auth)).status).toBe(404);
    expect((await request(app).get("/api/v1/data-consents").set(b.auth)).body.consents).toHaveLength(0);
    expect((await request(app).post(`/api/v1/data-consents/${consentId}/revoke`).set(b.auth).send({})).status).toBe(404);
    expect((await importCsv(app, b.auth, { consentId })).status).toBe(404); // cannot ride on A's consent
    expect((await request(app).get(`/api/v1/plan/today?date=${TODAY}`).set(b.auth)).body.plan.trace.evidence).toHaveLength(0);
    const exportB = await request(app).get("/api/v1/privacy/export").set(b.auth);
    expect(JSON.stringify(exportB.body)).not.toContain("SWIGGY");

    // A's data is untouched.
    const txn = store.read().transactions[a.userId]!.find((t) => t.id === txnId)!;
    expect(txn.category).not.toBe("Hacked");
    expect(txn.deletedAt).toBeNull();
    expect(store.read().dataConsents.find((c) => c.id === consentId)!.status).toBe("active");
  });
});

describe("logs and audit hygiene (SEC-3, SEC-6)", () => {
  const spies: ReturnType<typeof vi.spyOn>[] = [];
  afterEach(() => spies.splice(0).forEach((s) => s.mockRestore()));

  it("never writes descriptions, amounts or file contents to logs or the audit trail", async () => {
    const output: string[] = [];
    for (const level of ["log", "info", "warn", "error", "debug"] as const) {
      spies.push(vi.spyOn(console, level).mockImplementation((...args: unknown[]) => void output.push(args.map(String).join(" "))));
    }
    const { app, store } = freshApp();
    const { auth, userId } = await signup(app, "logs@example.com");
    await request(app).post("/api/v1/auth/login").send({ email: "logs@example.com", password: "supersecret1" });
    await request(app).post("/api/v1/auth/login").send({ email: "logs@example.com", password: "wrong-password" });
    await request(app).post("/api/v1/transactions").set(auth).send({ occurredAt: d(1), amountMinor: 98_765, direction: "debit", description: "SecretShop", category: "Food" });
    const consentId = await activeConsent(app, auth);
    await importCsv(app, auth, { consentId });
    await importCsv(app, auth, { consentId, content: "garbage" });
    await request(app).get(`/api/v1/plan/today?date=${TODAY}`).set(auth);
    await request(app).post("/api/v1/plan/simulate").set(auth).send({ amountMinor: 12.5 });
    await request(app).get("/api/v1/privacy/export").set(auth);
    await request(app).delete("/api/v1/privacy/account").set(auth).send({ confirm: "DELETE" });

    const audit = JSON.stringify(store.read().auditLogs);
    for (const secret of ["SecretShop", "98765", "987.65", "SWIGGY", "SALARY", "123450", "1,234.50", "supersecret1"]) {
      expect(output.join("\n")).not.toContain(secret);
      expect(audit).not.toContain(secret);
    }

    const actions = new Set(store.read().auditLogs.filter((a) => a.actor === userId).map((a) => a.action));
    for (const expected of ["auth.signup", "auth.login", "import.csv", "consent.requested", "consent.active", "privacy.export", "privacy.account_deleted"]) {
      expect(actions).toContain(expected);
    }
    expect(store.read().auditLogs.find((a) => a.action === "auth.login" && a.result === "denied")).toBeTruthy();
    for (const row of store.read().auditLogs) {
      expect(Object.keys(row).sort()).toEqual(["action", "actor", "id", "requestId", "result", "target", "timestamp"]);
    }
  });
});

describe("account deletion across all three layers (PRIV-2)", () => {
  it("removes source payloads, normalized records and derived data, then the session stops working", async () => {
    const { app, store } = freshApp();
    const { auth, userId } = await signup(app, "delete@example.com");
    const other = await signup(app, "keep@example.com");
    await request(app).put("/api/v1/financial-profile").set(auth).send({
      income: [{ label: "Salary", type: "salary", amount: 50_000 * R, frequency: "monthly", variability: "fixed", asOf: "2026-10-01" }],
    });
    const consentId = await activeConsent(app, auth);
    await importCsv(app, auth, { consentId });
    await request(app).get(`/api/v1/plan/today?date=${TODAY}`).set(auth);
    await request(app).put("/api/v1/plan/settings").set(auth).send({ savingsTargetMinor: 5_000 * R });
    await request(app).post("/api/v1/transactions").set(other.auth).send({ occurredAt: d(1), amountMinor: 100, direction: "debit", description: "x", category: "Food" });

    const before = store.read();
    expect(before.sourcePayloads.some((p) => p.userId === userId)).toBe(true);
    expect(before.planSnapshots[userId]!.length).toBeGreaterThan(0);

    expect((await request(app).delete("/api/v1/privacy/account").set(auth).send({})).status).toBe(422);
    const del = await request(app).delete("/api/v1/privacy/account").set(auth).send({ confirm: "DELETE" });
    expect(del.status).toBe(200);
    expect(del.body.summary.transactions).toBe(5);
    expect(del.body.summary.sourcePayloads).toBe(1);

    const db = store.read();
    // Source layer
    expect(db.sourcePayloads.some((p) => p.userId === userId)).toBe(false);
    // Normalized layer
    expect(db.transactions[userId]).toBeUndefined();
    expect(db.importBatches.some((b) => b.userId === userId)).toBe(false);
    expect(db.profiles[userId]).toBeUndefined();
    // Derived layer
    expect(db.planSnapshots[userId]).toBeUndefined();
    expect(db.planSettings[userId]).toBeUndefined();
    expect(db.decisions[userId]).toBeUndefined();
    // Identity and consents
    expect(db.users.some((u) => u.id === userId)).toBe(false);
    expect(db.dataConsents.some((c) => c.userId === userId)).toBe(false);
    expect(db.legalAcceptances.some((a) => a.userId === userId)).toBe(false);
    expect(db.sessions.some((s) => s.userId === userId)).toBe(false);
    // Nothing of the user's data survives anywhere in the store except opaque ids in audit/deletion records.
    expect(JSON.stringify({ ...db, auditLogs: [], deletionRequests: [] })).not.toContain(userId);
    expect(JSON.stringify(db)).not.toContain("delete@example.com");

    expect((await request(app).get("/api/v1/me").set(auth)).status).toBe(401);
    expect((await request(app).get("/api/v1/transactions").set(other.auth)).body.total).toBe(1);
  });
});

describe("retention job (PRIV-3)", () => {
  it("removes payloads past retention and audits the removal", async () => {
    const { app, store } = freshApp();
    const { auth } = await signup(app, "retention@example.com");
    const consentId = await activeConsent(app, auth);
    await importCsv(app, auth, { consentId });
    const payload = store.read().sourcePayloads[0]!;

    expect(purgeExpiredPayloads(store, new Date())).toBe(0);
    const later = new Date(Date.parse(payload.retainUntil) + 1000);
    expect(purgeExpiredPayloads(store, later)).toBe(1);

    const db = store.read();
    expect(db.sourcePayloads).toHaveLength(0);
    expect(db.importBatches[0]!.sourcePayloadRef).toBeNull();
    expect(Object.values(db.transactions).flat().every((t) => t.sourcePayloadRef === null)).toBe(true);
    expect(db.auditLogs.some((a) => a.action === "retention.payload_purged" && a.target === payload.id)).toBe(true);
    // Normalized records are kept.
    expect((await request(app).get("/api/v1/transactions").set(auth)).body.total).toBe(5);
  });
});

describe("schema and migration (DATA-1)", () => {
  it("database/schema.sql has no floating-point money columns", () => {
    const sql = readFileSync(resolve(__dirname, "../../../database/schema.sql"), "utf8");
    const columns = [...sql.matchAll(/^\s*([a-z_]+)\s+([a-z]+(?:\s+precision)?(?:\([^)]*\))?)/gim)];
    const money = columns.filter(([, name]) => /amount|balance|value|price|premium|emi|income|limit|minor|paise|saved|target_amount/i.test(name!));
    expect(money.length).toBeGreaterThan(5);
    for (const [, name, type] of money) {
      expect(`${name} ${type}`).not.toMatch(/\b(real|double precision|float\d*|numeric|decimal)\b/i);
    }
  });

  it("migrates legacy signed-amount transactions to the normalized shape", () => {
    const db = migrate({
      version: 1,
      transactions: {
        u1: [
          { id: "t1", userId: "u1", date: "2026-11-02", description: "Salary", amount: 5_000_000, currency: "INR", category: "Income", source: "seed", reviewStatus: "confirmed" },
          { id: "t2", userId: "u1", date: "2026-11-03", description: "Lunch", amount: 25_000, currency: "INR", category: "Food", source: "seed", reviewStatus: "confirmed" },
          { id: "t3", userId: "u1", date: "2026-11-04", description: "Cab", amount: -30_000, currency: "INR", category: "Transport", source: "manual", reviewStatus: "confirmed" },
        ],
      } as never,
    });
    const [salary, lunch, cab] = db.transactions.u1!;
    expect(salary).toMatchObject({ direction: "credit", amountMinor: 5_000_000, occurredAt: "2026-11-02", source: "seed" });
    expect(lunch).toMatchObject({ direction: "debit", amountMinor: 25_000 });
    expect(cab).toMatchObject({ direction: "debit", amountMinor: 30_000, source: "manual" });
    expect(db.version).toBe(3);
    expect(db.dataConsents).toEqual([]);
  });

  it("backfills ids on profile items stored without one", () => {
    const goal = { title: "Trip", targetAmount: 50_000 * R, targetDate: "2027-01-17", priority: "low", currentSaved: 0 };
    const db = migrate({
      version: 2,
      profiles: {
        u1: { goals: [goal, { ...goal, id: "goal_keep", userId: "u1" }], income: [{ label: "Salary" }] },
      } as never,
    });
    const [fixed, kept] = db.profiles.u1!.goals;
    expect(fixed!.id).toMatch(/^goal_/);
    expect(fixed!.userId).toBe("u1");
    expect(kept!.id).toBe("goal_keep");
    expect(db.profiles.u1!.income[0]!.id).toMatch(/^inc_/);
    expect(db.version).toBe(3);
  });
});

describe("profile item ids", () => {
  const goal = (title: string) => ({ title, targetAmount: 10_000 * R, targetDate: "2027-06-01", priority: "medium", currentSaved: 0 });

  it("assigns a unique id and userId to every saved item, and keeps echoed ids stable", async () => {
    const { app } = freshApp();
    const { auth, userId } = await signup(app, "ids@example.com");

    const saved = await request(app).put("/api/v1/financial-profile").set(auth).send({
      goals: [goal("A"), goal("B")],
      income: [{ label: "Salary", type: "salary", amount: 80_000 * R, frequency: "monthly", variability: "fixed", asOf: "2026-10-01" }],
    });
    expect(saved.status).toBe(200);

    const first = (await request(app).get("/api/v1/financial-profile").set(auth)).body;
    const goals = first.goals as Array<{ id: string; userId: string; title: string }>;
    expect(goals).toHaveLength(2);
    for (const g of goals) {
      expect(g.id).toMatch(/^goal_/);
      expect(g.userId).toBe(userId);
    }
    expect(new Set(goals.map((g) => g.id)).size).toBe(2);
    expect(first.income[0].id).toMatch(/^inc_/);

    // Deleting "A" by sending back the rest keeps "B"'s id.
    const b = goals.find((g) => g.title === "B")!;
    await request(app).put("/api/v1/financial-profile").set(auth).send({ goals: [{ ...goal("B"), id: b.id }] });
    const after = (await request(app).get("/api/v1/financial-profile").set(auth)).body;
    expect(after.goals.map((g: { id: string }) => g.id)).toEqual([b.id]);
  });

  it("does not honour ids the server did not issue to this user", async () => {
    const { app } = freshApp();
    const { auth } = await signup(app, "forge@example.com");
    await request(app).put("/api/v1/financial-profile").set(auth).send({ goals: [goal("A")] });
    const existing = (await request(app).get("/api/v1/financial-profile").set(auth)).body.goals[0].id as string;

    await request(app).put("/api/v1/financial-profile").set(auth).send({
      goals: [{ ...goal("X"), id: "goal_forged" }, { ...goal("A"), id: existing }, { ...goal("A2"), id: existing }],
    });
    const ids = (await request(app).get("/api/v1/financial-profile").set(auth)).body.goals.map((g: { id: string }) => g.id);
    expect(ids[0]).not.toBe("goal_forged");
    expect(ids[1]).toBe(existing);
    expect(ids[2]).not.toBe(existing);
    expect(new Set(ids).size).toBe(3);
  });
});
