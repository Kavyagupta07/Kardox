# Kardox — AI Financial Intelligence

**Phase 1: Personal Intelligence.** Kardox helps a user *see* their financial position and *understand* the consequences of a decision before they make it.

The single most important design rule:

> **The engine does the maths. The model only explains it.**
> No LLM ever performs arithmetic, and no feature in this phase can move money.

Every number the product shows carries a `formulaId` pointing at a versioned, deterministic formula, plus the exact input snapshot and assumption list used to produce it. If a metric cannot be explained or reproduced, it does not ship.

---

## What this phase does (and deliberately does not do)

| In scope | Out of scope (by design) |
| --- | --- |
| Financial twin: income, expenses, accounts, assets, liabilities, investments, insurance, goals | Executing any transaction, payment, or trade |
| Explainable metrics: net worth, cash flow, savings rate, emergency buffer, debt load | Autonomous or "AI-managed" investing |
| Scenario simulation: affordability, cash vs loan, buy now vs wait, goal planning, expense change | Any number that an LLM computed |
| Ask-AI assistant that classifies intent and routes to the deterministic engine | Live financial advice, guarantees, or forecasts of market returns |
| Consent ledger, data export, deletion requests, audit trail | Storing bank/broker credentials |

---

## Money & Maps V1 foundation

The V1 brief (daily plan, consent readiness, compliance guardrails) is built mobile-first:

- `packages/plan-engine`: deterministic safe-to-spend engine with a trace on every result. The model is in [docs/financial-models/daily-plan.md](docs/financial-models/daily-plan.md).
- One ingestion path for manual quick-add and CSV import, with dedupe, provenance and an encrypted raw-payload store with retention.
- Consent state machine behind a `FinancialDataProvider` interface (manual/CSV now, AA adapters later). Terms, privacy notice and data consent are kept separate.
- Full account deletion across all three data layers.

Requirement-by-requirement status: [docs/v1-requirements.md](docs/v1-requirements.md). Open founder decisions: [docs/decisions.md](docs/decisions.md).

## Repository layout

```
kardox/
├─ apps/
│  ├─ api/                 Express 4 + tsx. REST API under /api/v1
│  └─ web/                 React 18 + Vite 5 + Tailwind + Recharts SPA
├─ packages/
│  ├─ shared-types/        The data contract (money, domain, decision, api)
│  ├─ financial-engine/    Pure deterministic metrics + formulas
│  ├─ scenario-engine/     Pure scenario evaluation on top of the engine
│  ├─ plan-engine/         Pure daily safe-to-spend plan + change explanation
│  └─ validation/          Zod schemas for every API boundary
├─ database/
│  └─ schema.sql           PostgreSQL DDL + RLS (the production target)
└─ scripts/
```

### Why engine logic is a package, not a service

`financial-engine` and `scenario-engine` are pure functions over plain data: no I/O, no database, no clock, no framework. They are consumed identically by the API and by tests. This is what makes a metric reproducible — the API cannot accidentally compute a number differently from the way it was verified.

---

## Design decisions worth knowing

- **Money is integer paise, everywhere.** `₹8,00,000` is stored and passed as `80000000`. Rupees exist only in the UI, converted at the presentation boundary via `toPaise` / `toRupees`. Floats never touch money.
- **Every metric is a `MetricValue`** carrying `name`, `value`, `unit`, `currency`, and `formulaId`. There is no bare number in a result payload.
- **Snapshots are immutable.** Analyses record `dataSnapshotId` and `dataVersion`, so a decision can be re-explained and recalculated against newer data rather than silently drifting.
- **Warnings are first-class.** A scenario returns structured warnings (e.g. "this EMI uses more than 40% of your monthly surplus") instead of burying risk in prose.
- **Sessions are opaque and hashed.** Only the SHA-256 hash of a token is stored; a database leak cannot be replayed.
- **The assistant is honestly labelled.** Chat responses carry `isDemo: true` and the assistant refuses to invent a loan rate or tenure rather than guessing.
- **Consent is a ledger.** Consent rows are append-only; revocation stamps `revokedAt` and history is preserved.
- **Tone is opt-in and bounded.** Roast-style tones exist, but the design rule is that tone is never used to shame a user about debt or hardship.
- **We do not over-claim security.** The prototype says plainly that it stores data in a local JSON file; the DDL documents the real production posture (RLS, least privilege, encryption at rest).

---

## Deterministic formulas

Each is registered in `packages/financial-engine/src/formulas.ts` with its exact definition and a `FE-*` identifier, so a value shown in the UI can be traced back to one sentence of maths.

`FE-NETWORTH-1`, `FE-ASSETSUM-1`, `FE-LIABSUM-1`, `FE-INCOME-MONTHLY-1`, `FE-EXPENSE-MONTHLY-1`, `FE-ESSENTIAL-MONTHLY-1`, `FE-LIQUID-1`, `FE-DEBT-PAYMENTS-1`, `FE-CASHFLOW-1`, `FE-SAVINGS-RATE-1`, `FE-EMERGENCY-BUFFER-1`, `FE-EMI-1`, `FE-TOTAL-INTEREST-1`, `FE-AFFORDABILITY-1`, `FE-CASHVSLOAN-1`, `FE-WAIT-PROJECTION-1`, `FE-MONTHS-TO-AFFORD-1`, `FE-GOAL-CONTRIB-1`, `FE-EXPENSE-CHANGE-1`

Formula set is versioned (`formulaVersion`, currently `1.0.0`) and stamped onto every decision record.

---

## Getting started

Requires Node 20+ (developed on Node 22).

```bash
npm install

# terminal 1 — API on :4000
npm run dev:api

# terminal 2 — web on :5173 (proxies /api to :4000)
npm run dev:web
```

Or both at once:

```bash
npm run dev
```

Then open <http://localhost:5173>.

---

## Running with Docker

Requires Docker Desktop (or Docker Engine + Compose v2).

```bash
docker compose up -d --build     # or: npm run docker:up
```

Then open **<http://localhost:8080>**.

| Service | Container port | Host port | What it is |
| --- | --- | --- | --- |
| `web` | 80 | `8080` | nginx serving the built SPA, reverse-proxying `/api` to the API |
| `api` | 4000 | `4000` | Express API (exposed for direct `curl`) |
| `api-data` | — | named volume | Persists `apps/api/data/db.json` |

Handy commands (also exposed as `npm run docker:*`):

```bash
docker compose ps                  # status + health of each service
docker compose logs -f api         # follow API logs
docker compose down                # stop, KEEP your data
docker compose down -v             # stop and WIPE the api-data volume
docker compose up -d --build       # rebuild after changing code or deps
```

Because nginx proxies `/api` on the same origin, the browser never makes a cross-origin
request, so CORS is not involved in the Docker setup at all.

### How the images are built

Both Dockerfiles use the **repository root as the build context**, because this is an
npm workspaces monorepo and the workspace lockfile lives at the root.

- **`apps/api/Dockerfile`** — two stages: a `deps` stage that copies only the
  `package.json` manifests and runs `npm ci` (so ordinary source edits don't
  invalidate the dependency layer), then a slim runtime stage. Runs as the non-root
  `node` user; only the data directory is chowned, since that is the sole path the
  process writes to.
- **`apps/web/Dockerfile`** — builds the SPA with Vite, then copies the static
  `dist/` into an `nginx:alpine` image. `VITE_API_URL` is deliberately left unset so
  the client calls the relative `/api/v1`, which nginx forwards to the `api` service.
- **`.dockerignore`** keeps `node_modules`, build output, and the local JSON store out
  of the build context — which also prevents host (Windows) `node_modules` from being
  copied into a Linux image.

### Runtime model (why the API image carries `tsx`)

Each `@afi/*` workspace package points its `exports` at **raw TypeScript source**
(`./src/index.ts`) rather than compiled output, so there is nothing to `--omit=dev`
against: the API needs `tsx` plus the dev dependencies at runtime. That is a
deliberate prototype trade-off — the API's dev and production paths stay identical, and
`tsc` type checking is enforced separately.

If you want a leaner production image, bundle the API to a single file and drop
`tsx` from the runtime stage:

```bash
npm i -D -w @afi/api esbuild
npx esbuild apps/api/src/server.ts --bundle --platform=node --target=node22 \
  --format=cjs --outfile=apps/api/dist/server.cjs
node apps/api/dist/server.cjs
```

Bundling inlines the workspace packages, so the runtime stage then only needs
`node` and `dist/server.cjs` — no `node_modules` at all.

### Notes and gotchas

- **`NODE_ENV` defaults to `development` on purpose.** Phase 1 has no email provider,
  so `production` would disable the dev-only demo login *and* the returned verification
  token, leaving no way to sign in. Make it real before switching.
- **The first `docker compose up` can be slow** on a machine with slow Docker disk I/O,
  because Docker has to unpack the image layers. The API healthcheck allows a 90s
  start-period for exactly this; normal boot is ~2s.
- **PostgreSQL is not wired up.** `database/schema.sql` is ready and `docker-compose.yml`
  contains a commented-out `postgres` service, but nothing connects to it yet — the API
  still uses the JSON file store, and the stack is deliberately not dressed up to imply
  otherwise.

## Demo account (development only)

`POST /api/v1/dev/demo-login` seeds and signs in a demo user, exposed only when not in production:

- **Email:** `demo@kardox.app`
- **Password:** `demo12345`

The seeded twin includes income, expenses, accounts, assets, goals, and a mix of manual/import transactions so every screen has realistic data.

## Quality gates

```bash
npm run typecheck   # all workspaces, strict TS
npm test            # financial-engine + scenario-engine + api + web
npm run build       # web production bundle (route-level code splitting)
npm run clean       # remove build + data artefacts
```

Current status: **54 tests passing** — 29 financial-engine, 8 scenario-engine, 12 API integration, 5 web. All workspaces typecheck clean.

---

## API surface

All routes are versioned under `/api/v1` and authenticated with `Authorization: Bearer <token>` unless noted.

| Method | Route | Purpose |
| --- | --- | --- |
| `GET` | `/health` | Liveness |
| `POST` | `/auth/signup` · `/auth/login` · `/auth/verify-email` | Identity |
| `POST` | `/dev/demo-login` | Seed + sign in the demo user (dev only) |
| `GET` | `/me` · `PATCH /me/preferences` | Account + preferences |
| `GET/PUT` | `/financial-profile` | The financial twin |
| `GET` | `/dashboard` | Metrics, completeness, goals, insights, warnings |
| `GET/POST/DELETE` | `/transactions` | Transactions and review status |
| `POST` | `/decisions` | Run a scenario; persists an explainable record |
| `GET` | `/decisions` · `POST /decisions/:id/recalculate` | History and re-analysis |
| `POST` | `/chat` | Intent-classified assistant (deterministic, `isDemo: true`) |
| `GET` | `/privacy/consents` · `POST /privacy/consents/:id/revoke` | Consent ledger |
| `GET` | `/privacy/export` | Full data export (attachment) |
| `POST` | `/privacy/deletion-request` | Erasure request queue |

### Example: run a scenario

```bash
curl -X POST http://localhost:4000/api/v1/decisions \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"type":"cash_vs_loan","params":{
        "purchaseLabel":"a car","price":80000000,"downPayment":20000000,
        "annualRatePct":11,"tenureMonths":48,"fees":2500000}}'
```

The response returns two scenarios (`pay_cash`, `take_loan`) with per-metric `formulaId`s, explicit assumptions, limitations, and structured warnings.

---

## Scenario types

| Type | Question it answers | Key outputs |
| --- | --- | --- |
| `affordability` | Can I afford this right now? | cash after purchase, buffer months, affordability verdict |
| `cash_vs_loan` | Pay in full or finance it? | EMI, total interest, total cost, cash retained, surplus after EMI |
| `buy_now_vs_wait` | Buy now or delay and save? | projected balance, months to afford, interest earned while waiting |
| `goal_contribution` | What monthly saving hits my target? | required monthly contribution, projection vs target date |
| `expense_change` | What does this expense change cost me? | annualised cost, new savings rate, buffer impact |

---

## Production migration path

1. Apply `database/schema.sql` to PostgreSQL 14+. It mirrors the file store 1:1 and adds row level security on every user-scoped table.
2. Implement the same store interface against SQL (the API already talks to an interface, not a file), setting `app.current_user_id` per transaction so RLS enforces isolation.
3. Replace the dev-only demo login with real email verification delivery.
4. Add encryption at rest, key rotation, and least-privilege database roles before handling real financial data.
5. Add the first real data import (bank statement / broker file) behind the existing consent ledger — import is the highest-risk surface and stays behind explicit consent and review status.

---

## Trust principles

1. Deterministic engine, not a language model, computes every figure.
2. Every metric is traceable to a `formulaId` and a versioned formula.
3. Every analysis stores its assumptions, snapshot, and limitations.
4. Nothing in this phase can spend, transfer, or trade.
5. Tone never shames a user about debt or hardship.
6. Security claims match reality — including saying what this prototype does *not* do.
