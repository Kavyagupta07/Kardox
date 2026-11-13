import { beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import { createApp } from "../src/app.js";
import { Store } from "../src/store/store.js";
import { clearRateLimits } from "../src/middleware/rateLimit.js";

function freshApp() {
  const store = new Store(null);
  return { app: createApp(store), store };
}

const R = 100;
const LEGAL = { acceptedTermsVersion: "2026-11-14", acceptedPrivacyNoticeVersion: "2026-11-14" };

beforeEach(() => {
  clearRateLimits();
});

describe("health", () => {
  it("reports ok", async () => {
    const { app } = freshApp();
    const res = await request(app).get("/api/v1/health");
    expect(res.status).toBe(200);
    expect(res.body.status).toBe("ok");
  });
});

describe("auth flow", () => {
  it("signs up, verifies email, and returns the current user", async () => {
    const { app } = freshApp();
    const signup = await request(app)
      .post("/api/v1/auth/signup")
      .send({ email: "Asha@Example.com", password: "supersecret1", displayName: "Asha", profileType: "salaried", ...LEGAL });

    expect(signup.status).toBe(201);
    expect(signup.body.user.email).toBe("asha@example.com");
    expect(signup.body.user.verified).toBe(false);
    const token = signup.body.token as string;
    const verification = signup.body.devVerificationToken as string;
    expect(verification).toBeTruthy();

    const me = await request(app).get("/api/v1/me").set("authorization", `Bearer ${token}`);
    expect(me.status).toBe(200);
    expect(me.body.preferences.displayName).toBe("Asha");

    const verified = await request(app).post("/api/v1/auth/verify-email").send({ token: verification });
    expect(verified.status).toBe(200);

    const me2 = await request(app).get("/api/v1/me").set("authorization", `Bearer ${token}`);
    expect(me2.body.verified).toBe(true);
  });

  it("rejects duplicate emails", async () => {
    const { app } = freshApp();
    const body = { email: "dup@example.com", password: "supersecret1", displayName: "Dup", profileType: "student", ...LEGAL };
    await request(app).post("/api/v1/auth/signup").send(body);
    const second = await request(app).post("/api/v1/auth/signup").send(body);
    expect(second.status).toBe(409);
    expect(second.body.error.code).toBe("conflict");
  });

  it("rejects a weak password with a validation error", async () => {
    const { app } = freshApp();
    const res = await request(app)
      .post("/api/v1/auth/signup")
      .send({ email: "weak@example.com", password: "short", displayName: "Weak", profileType: "other", ...LEGAL });
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe("validation_error");
  });

  it("does not authenticate without a token", async () => {
    const { app } = freshApp();
    const res = await request(app).get("/api/v1/dashboard");
    expect(res.status).toBe(401);
  });
});

describe("profile, dashboard and decisions", () => {
  it("saves a profile and computes a coherent dashboard", async () => {
    const { app } = freshApp();
    const signup = await request(app)
      .post("/api/v1/auth/signup")
      .send({ email: "p@example.com", password: "supersecret1", displayName: "P", profileType: "salaried", ...LEGAL });
    const token = signup.body.token as string;
    const auth = { authorization: `Bearer ${token}` };

    const update = await request(app).put("/api/v1/financial-profile").set(auth).send({
      income: [{ label: "Salary", type: "salary", amount: 80_000 * R, frequency: "monthly", variability: "fixed", asOf: "2026-10-01" }],
      expenses: [{ label: "Rent", category: "Housing", amount: 25_000 * R, frequency: "monthly", essential: true, asOf: "2026-10-01" }],
      accounts: [{ type: "savings", label: "Bank", balance: 300_000 * R, asOf: "2026-10-01" }],
      completeOnboarding: true,
    });
    expect(update.status).toBe(200);
    expect(update.body.completeness).toBeGreaterThan(0);

    const dash = await request(app).get("/api/v1/dashboard").set(auth);
    expect(dash.status).toBe(200);
    expect(dash.body.metrics.monthlyIncome).toBe(80_000 * R);
    expect(dash.body.metrics.availableCashFlow).toBe(55_000 * R);
    expect(dash.body.metrics.netWorth).toBe(300_000 * R);
    expect(dash.body.insights.length).toBeGreaterThan(0);
  });

  it("runs an affordability decision end to end", async () => {
    const { app } = freshApp();
    const login = await request(app).post("/api/v1/dev/demo-login").send({});
    const auth = { authorization: `Bearer ${login.body.token}` };

    const res = await request(app)
      .post("/api/v1/decisions")
      .set(auth)
      .send({ type: "affordability", params: { purchaseLabel: "a bike", purchasePrice: 200_000 * R } });

    expect(res.status).toBe(201);
    expect(res.body.type).toBe("affordability");
    expect(res.body.scenarios[0].metrics.cashAfterPurchase.formulaId).toBe("FE-AFFORDABILITY-1");

    const list = await request(app).get("/api/v1/decisions").set(auth);
    expect(list.body.decisions).toHaveLength(1);
  });

  it("rejects an invalid decision payload with 422", async () => {
    const { app } = freshApp();
    const login = await request(app).post("/api/v1/dev/demo-login").send({});
    const auth = { authorization: `Bearer ${login.body.token}` };
    const res = await request(app)
      .post("/api/v1/decisions")
      .set(auth)
      .send({ type: "affordability", params: { purchasePrice: -100 } });
    expect(res.status).toBe(422);
  });

  it("never lets one user read another user's analysis", async () => {
    const { app } = freshApp();
    const a = await request(app).post("/api/v1/dev/demo-login").send({});
    const authA = { authorization: `Bearer ${a.body.token}` };
    const created = await request(app)
      .post("/api/v1/decisions")
      .set(authA)
      .send({ type: "affordability", params: { purchaseLabel: "x", purchasePrice: 1000 * R } });
    const decisionId = created.body.decisionId as string;

    const b = await request(app)
      .post("/api/v1/auth/signup")
      .send({ email: "other@example.com", password: "supersecret1", displayName: "Other", profileType: "other", ...LEGAL });
    const authB = { authorization: `Bearer ${b.body.token}` };

    const res = await request(app).get(`/api/v1/decisions/${decisionId}`).set(authB);
    expect(res.status).toBe(404);
  });
});

describe("chat assistant", () => {
  it("runs a deterministic affordability answer when given a price", async () => {
    const { app } = freshApp();
    const login = await request(app).post("/api/v1/dev/demo-login").send({});
    const auth = { authorization: `Bearer ${login.body.token}` };

    const res = await request(app).post("/api/v1/chat").set(auth).send({ message: "Can I afford a 2 lakh bike?" });
    expect(res.status).toBe(200);
    expect(res.body.intent).toBe("affordability");
    expect(res.body.isDemo).toBe(true);
    expect(res.body.decision).not.toBeNull();
  });

  it("asks for missing inputs instead of guessing a loan rate", async () => {
    const { app } = freshApp();
    const login = await request(app).post("/api/v1/dev/demo-login").send({});
    const auth = { authorization: `Bearer ${login.body.token}` };

    const res = await request(app).post("/api/v1/chat").set(auth).send({ message: "Should I take a loan for a 5 lakh car?" });
    expect(res.body.decision).toBeNull();
    expect(res.body.missingInputs.join(" ")).toMatch(/rate/i);
    expect(res.body.confidence).toBeNull();
  });

  it("reports a lower confidence when inputs had to be assumed", async () => {
    const { app } = freshApp();
    const login = await request(app).post("/api/v1/dev/demo-login").send({});
    const auth = { authorization: `Bearer ${login.body.token}` };

    const stated = await request(app).post("/api/v1/chat").set(auth).send({ message: "Can I afford a 2 lakh bike?" });
    const assumed = await request(app).post("/api/v1/chat").set(auth).send({ message: "Should I wait to buy a 2 lakh bike?" });

    expect(stated.body.confidence.score).toBeGreaterThan(assumed.body.confidence.score);
    expect(stated.body.confidence.level).toMatch(/high|medium|low/);
    expect(stated.body.basedOn.length).toBeGreaterThan(0);
  });
});

describe("privacy", () => {
  it("exports user data and records a deletion request", async () => {
    const { app } = freshApp();
    const login = await request(app).post("/api/v1/dev/demo-login").send({});
    const auth = { authorization: `Bearer ${login.body.token}` };

    const exportRes = await request(app).get("/api/v1/privacy/export").set(auth);
    expect(exportRes.status).toBe(200);
    expect(exportRes.body.snapshot).toBeTruthy();

    const del = await request(app).post("/api/v1/privacy/deletion-request").set(auth).send({});
    expect(del.status).toBe(202);
    expect(del.body.status).toBe("pending");
  });
});
