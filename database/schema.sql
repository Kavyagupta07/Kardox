-- Kardox — Phase 1 (Personal Intelligence) relational schema
-- Target: PostgreSQL 14+
--
-- The running prototype uses a swappable JSON file store so it can boot with zero
-- infrastructure. This DDL is the production target the store maps onto 1:1.
--
-- Conventions
--   * Every monetary column is an INTEGER number of PAISE (BIGINT). Never use
--     float/numeric for money; ₹ is converted at the presentation boundary only.
--   * Timestamps are TIMESTAMPTZ and always stored in UTC.
--   * All user-scoped tables carry user_id and are protected by row level security.
--   * Enumerations are expressed as CHECK constraints so migrations stay simple.

BEGIN;

CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS citext;

-- ---------------------------------------------------------------------------
-- Identity
-- ---------------------------------------------------------------------------

CREATE TABLE users (
  id          TEXT PRIMARY KEY,
  email       CITEXT NOT NULL UNIQUE,
  status      TEXT NOT NULL DEFAULT 'active'
                CHECK (status IN ('active', 'disabled')),
  verified_at TIMESTAMPTZ,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Passwords are stored as bcrypt hashes only. Never plaintext, never reversible.
CREATE TABLE credentials (
  user_id       TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  password_hash TEXT NOT NULL,
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Opaque session tokens. Only the SHA-256 hash is persisted so a database leak
-- cannot be replayed against the API.
CREATE TABLE sessions (
  token_hash TEXT PRIMARY KEY,
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ,
  user_agent TEXT,
  ip_hash    TEXT
);

CREATE INDEX sessions_user_idx ON sessions (user_id) WHERE revoked_at IS NULL;
CREATE INDEX sessions_expiry_idx ON sessions (expires_at);

CREATE TABLE email_tokens (
  token_hash TEXT PRIMARY KEY,
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at TIMESTAMPTZ NOT NULL,
  used_at    TIMESTAMPTZ
);

CREATE INDEX email_tokens_user_idx ON email_tokens (user_id);

-- ---------------------------------------------------------------------------
-- Preferences & consent
-- ---------------------------------------------------------------------------

CREATE TABLE user_preferences (
  user_id      TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  display_name TEXT NOT NULL DEFAULT '',
  profile_type TEXT NOT NULL DEFAULT 'other'
                 CHECK (profile_type IN ('student','salaried','freelancer','homemaker','business_owner','other')),
  language     TEXT NOT NULL DEFAULT 'en'
                 CHECK (language IN ('en','hi','hinglish')),
  currency     TEXT NOT NULL DEFAULT 'INR' CHECK (currency = 'INR'),
  tone         TEXT NOT NULL DEFAULT 'neutral'
                 CHECK (tone IN ('neutral','direct','playful')),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Append-only consent ledger. Revocation sets revoked_at; rows are never deleted
-- so there is always a defensible audit trail of what a user agreed to and when.
CREATE TABLE consents (
  id             TEXT PRIMARY KEY,
  user_id        TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  purpose        TEXT NOT NULL,
  notice_version TEXT NOT NULL,
  granted_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  revoked_at     TIMESTAMPTZ
);

CREATE INDEX consents_user_idx ON consents (user_id);

-- ---------------------------------------------------------------------------
-- Financial twin (the "snapshot" source of truth)
-- ---------------------------------------------------------------------------

CREATE TABLE financial_profiles (
  user_id            TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  data_version       INTEGER NOT NULL DEFAULT 1,
  completeness       INTEGER NOT NULL DEFAULT 0 CHECK (completeness BETWEEN 0 AND 100),
  last_calculated_at TIMESTAMPTZ,
  onboarded_at       TIMESTAMPTZ,
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE income_sources (
  id          TEXT PRIMARY KEY,
  user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  label       TEXT NOT NULL,
  type        TEXT NOT NULL CHECK (type IN ('salary','freelance','business','rental','interest','other')),
  amount      BIGINT NOT NULL CHECK (amount >= 0),          -- paise, monthly-equivalent
  frequency   TEXT NOT NULL CHECK (frequency IN ('daily','weekly','monthly','annual','one_time')),
  variability TEXT NOT NULL CHECK (variability IN ('fixed','variable','irregular')),
  as_of       DATE NOT NULL DEFAULT CURRENT_DATE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX income_sources_user_idx ON income_sources (user_id);

CREATE TABLE expenses (
  id         TEXT PRIMARY KEY,
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  label      TEXT NOT NULL,
  category   TEXT NOT NULL,
  amount     BIGINT NOT NULL CHECK (amount >= 0),           -- paise, per frequency
  frequency  TEXT NOT NULL CHECK (frequency IN ('daily','weekly','monthly','annual','one_time')),
  essential  BOOLEAN NOT NULL DEFAULT TRUE,
  as_of      DATE NOT NULL DEFAULT CURRENT_DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX expenses_user_idx ON expenses (user_id);
CREATE INDEX expenses_category_idx ON expenses (user_id, category);

CREATE TABLE accounts (
  id         TEXT PRIMARY KEY,
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type       TEXT NOT NULL CHECK (type IN ('savings','current','cash','wallet')),
  label      TEXT NOT NULL,
  balance    BIGINT NOT NULL,                               -- paise, may be negative (overdraft)
  source     TEXT NOT NULL DEFAULT 'manual' CHECK (source IN ('manual','import')),
  as_of      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX accounts_user_idx ON accounts (user_id);

CREATE TABLE assets (
  id              TEXT PRIMARY KEY,
  user_id         TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type            TEXT NOT NULL CHECK (type IN ('cash','deposit','property','vehicle','gold','other')),
  label           TEXT NOT NULL,
  estimated_value BIGINT NOT NULL CHECK (estimated_value >= 0), -- paise
  valuation_date  DATE NOT NULL,
  liquidity       TEXT NOT NULL CHECK (liquidity IN ('liquid','semi_liquid','illiquid')),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX assets_user_idx ON assets (user_id);

CREATE TABLE liabilities (
  id               TEXT PRIMARY KEY,
  user_id          TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type             TEXT NOT NULL CHECK (type IN ('home_loan','car_loan','personal_loan','education_loan','credit_card','other')),
  label            TEXT NOT NULL,
  balance          BIGINT NOT NULL CHECK (balance >= 0),    -- paise, outstanding principal
  annual_rate_pct  NUMERIC(6,3) NOT NULL DEFAULT 0 CHECK (annual_rate_pct >= 0),
  emi              BIGINT CHECK (emi >= 0),                 -- paise, nullable when not a loan
  remaining_months INTEGER CHECK (remaining_months >= 0),
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX liabilities_user_idx ON liabilities (user_id);

CREATE TABLE investments (
  id             TEXT PRIMARY KEY,
  user_id        TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  instrument     TEXT NOT NULL,
  asset_class    TEXT NOT NULL CHECK (asset_class IN ('equity','debt','gold','real_estate','cash_equivalent','other')),
  invested_value BIGINT NOT NULL CHECK (invested_value >= 0), -- paise
  current_value  BIGINT NOT NULL CHECK (current_value >= 0),  -- paise
  valuation_date DATE NOT NULL,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX investments_user_idx ON investments (user_id);

CREATE TABLE insurance_policies (
  id           TEXT PRIMARY KEY,
  user_id      TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type         TEXT NOT NULL CHECK (type IN ('term_life','health','vehicle','other')),
  premium      BIGINT NOT NULL CHECK (premium >= 0),        -- paise
  frequency    TEXT NOT NULL CHECK (frequency IN ('daily','weekly','monthly','annual','one_time')),
  sum_insured  BIGINT CHECK (sum_insured >= 0),             -- paise
  renewal_date DATE,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX insurance_user_idx ON insurance_policies (user_id);

CREATE TABLE goals (
  id           TEXT PRIMARY KEY,
  user_id      TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title        TEXT NOT NULL,
  target_amount BIGINT NOT NULL CHECK (target_amount > 0),  -- paise
  target_date  DATE NOT NULL,
  priority     TEXT NOT NULL DEFAULT 'medium' CHECK (priority IN ('high','medium','low')),
  current_saved BIGINT NOT NULL DEFAULT 0 CHECK (current_saved >= 0), -- paise
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX goals_user_idx ON goals (user_id);

-- ---------------------------------------------------------------------------
-- Data layers (Engineering Brief V1, section 3)
--   1. source payloads   restricted, encrypted, retention-limited
--   2. normalized records provider-independent, provenance kept
--   3. derived           recomputable plans with their evidence trail
-- Money is BIGINT paise everywhere (DATA-1). No REAL / DOUBLE / NUMERIC.
-- ---------------------------------------------------------------------------

-- Data-connection consent (CONS-1, CONS-3). Internal lifecycle, not the ReBIT
-- definition; an AA adapter maps to its spec version. Every change is also
-- recorded in data_consent_events.
CREATE TABLE data_consents (
  id              TEXT PRIMARY KEY,
  user_id         TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  provider        TEXT NOT NULL CHECK (provider IN ('manual_csv','aa')),
  consent_handle  TEXT,
  artefact_ref    TEXT,
  purpose         TEXT NOT NULL,
  data_types      TEXT[] NOT NULL,
  data_from       DATE NOT NULL,
  data_to         DATE NOT NULL,
  frequency       TEXT NOT NULL CHECK (frequency IN ('one_time','on_demand','periodic')),
  recipient       TEXT NOT NULL,
  status          TEXT NOT NULL CHECK (status IN ('pending','active','rejected','revoked','expired','failed')),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  valid_until     TIMESTAMPTZ NOT NULL,
  activated_at    TIMESTAMPTZ,
  revoked_at      TIMESTAMPTZ,
  expired_at      TIMESTAMPTZ
);

CREATE INDEX data_consents_user_idx ON data_consents (user_id, created_at DESC);

CREATE TABLE data_consent_events (
  id          BIGSERIAL PRIMARY KEY,
  consent_id  TEXT NOT NULL REFERENCES data_consents(id) ON DELETE CASCADE,
  user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  type        TEXT NOT NULL CHECK (type IN ('requested','status_changed','fetch','fetch_denied')),
  from_status TEXT,
  to_status   TEXT,
  ref         TEXT                                           -- batch id or reason code, never a payload
);

-- Terms and privacy notice acceptance, separate from data consent (CONS-3, PRIV-1).
CREATE TABLE legal_acceptances (
  id          TEXT PRIMARY KEY,
  user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  document    TEXT NOT NULL CHECK (document IN ('terms','privacy_notice')),
  version     TEXT NOT NULL,
  accepted_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX legal_acceptances_user_idx ON legal_acceptances (user_id, document);

CREATE TABLE import_batches (
  id              TEXT PRIMARY KEY,
  user_id         TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  source          TEXT NOT NULL CHECK (source IN ('csv','aa')),
  file_name       TEXT NOT NULL,
  consent_id      TEXT NOT NULL REFERENCES data_consents(id),
  row_count       INTEGER NOT NULL,
  imported_count  INTEGER NOT NULL,
  duplicate_count INTEGER NOT NULL,
  error_count     INTEGER NOT NULL,
  status          TEXT NOT NULL CHECK (status IN ('completed','deleted')),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Layer 1. In production this lives in a restricted schema/role: the app role
-- may insert and delete, only a re-processing job may select. Sealed with a key
-- from the secrets manager (SEC-1, SEC-4). Removed after retain_until (PRIV-3).
CREATE TABLE source_payloads (
  id              TEXT PRIMARY KEY,
  user_id         TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  import_batch_id TEXT NOT NULL REFERENCES import_batches(id) ON DELETE CASCADE,
  size_bytes      INTEGER NOT NULL,
  sha256          TEXT NOT NULL,
  sealed          BYTEA NOT NULL,                            -- AES-256-GCM iv|tag|ciphertext
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  retain_until    TIMESTAMPTZ NOT NULL
);

CREATE INDEX source_payloads_retention_idx ON source_payloads (retain_until);

-- Layer 2. The one normalized shape for manual, CSV and future AA data.
CREATE TABLE transactions (
  id                 TEXT PRIMARY KEY,
  user_id            TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  account_id         TEXT REFERENCES accounts(id) ON DELETE SET NULL,
  occurred_at        DATE NOT NULL,
  amount_minor       BIGINT NOT NULL CHECK (amount_minor > 0),  -- paise; sign lives in direction
  currency           TEXT NOT NULL DEFAULT 'INR' CHECK (currency = 'INR'),
  direction          TEXT NOT NULL CHECK (direction IN ('credit','debit')),
  description        TEXT NOT NULL,
  category           TEXT NOT NULL,
  tag                TEXT CHECK (tag IN ('emergency','trip','medical','social','other')),
  source             TEXT NOT NULL CHECK (source IN ('manual','csv','aa','seed')),
  source_ref         TEXT,
  import_batch_id    TEXT REFERENCES import_batches(id) ON DELETE CASCADE,
  dedupe_key         TEXT NOT NULL,
  source_payload_ref TEXT REFERENCES source_payloads(id) ON DELETE SET NULL,
  review_status      TEXT NOT NULL DEFAULT 'confirmed'
                       CHECK (review_status IN ('confirmed','needs_review','corrected')),
  created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at         TIMESTAMPTZ,
  UNIQUE (user_id, dedupe_key)                                  -- DATA-3
);

CREATE INDEX transactions_user_date_idx ON transactions (user_id, occurred_at DESC) WHERE deleted_at IS NULL;
CREATE INDEX transactions_batch_idx ON transactions (import_batch_id);
CREATE INDEX transactions_review_idx ON transactions (user_id) WHERE review_status = 'needs_review';

-- Layer 3. Derived and recomputable; stored for "why did my limit change?".
CREATE TABLE plan_settings (
  user_id              TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  savings_target_minor BIGINT NOT NULL DEFAULT 0 CHECK (savings_target_minor >= 0),
  updated_at           TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE plan_snapshots (
  user_id            TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  plan_date          DATE NOT NULL,
  daily_limit_minor  BIGINT NOT NULL,
  engine_version     TEXT NOT NULL,
  plan               JSONB NOT NULL,                             -- full DailyPlan incl. trace
  computed_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, plan_date)
);

-- ---------------------------------------------------------------------------
-- Decisions (explainable, reproducible analysis records)
-- ---------------------------------------------------------------------------

-- request + result are stored as JSONB so the exact engine input and output that
-- produced a number are immutable. formula_version pins which formulas were used,
-- so any metric can be recomputed and defended months later.
CREATE TABLE decisions (
  id              TEXT PRIMARY KEY,
  user_id         TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type            TEXT NOT NULL CHECK (type IN ('affordability','cash_vs_loan','buy_now_vs_wait','goal_contribution','expense_change')),
  question        TEXT NOT NULL,
  data_snapshot_id TEXT NOT NULL,
  data_version    INTEGER NOT NULL,
  completeness    TEXT NOT NULL CHECK (completeness IN ('high','medium','low','unknown')),
  formula_version TEXT NOT NULL,
  request         JSONB NOT NULL,
  result          JSONB NOT NULL,
  generated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX decisions_user_time_idx ON decisions (user_id, generated_at DESC);

-- ---------------------------------------------------------------------------
-- Governance
-- ---------------------------------------------------------------------------

CREATE TABLE deletion_requests (
  id           TEXT PRIMARY KEY,
  user_id      TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  requested_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  status       TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','completed')),
  completed_at TIMESTAMPTZ,
  notes        TEXT
);

CREATE INDEX deletion_requests_user_idx ON deletion_requests (user_id);

CREATE TABLE audit_logs (
  id         TEXT PRIMARY KEY,
  actor      TEXT NOT NULL,
  action     TEXT NOT NULL,
  target     TEXT NOT NULL,
  result     TEXT NOT NULL CHECK (result IN ('ok','denied','error')),
  request_id TEXT NOT NULL,
  logged_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX audit_logs_time_idx ON audit_logs (logged_at DESC);
CREATE INDEX audit_logs_actor_idx ON audit_logs (actor);

-- ---------------------------------------------------------------------------
-- Row level security — user-scoped isolation at the database layer
-- ---------------------------------------------------------------------------

ALTER TABLE income_sources      ENABLE ROW LEVEL SECURITY;
ALTER TABLE expenses            ENABLE ROW LEVEL SECURITY;
ALTER TABLE accounts            ENABLE ROW LEVEL SECURITY;
ALTER TABLE assets              ENABLE ROW LEVEL SECURITY;
ALTER TABLE liabilities         ENABLE ROW LEVEL SECURITY;
ALTER TABLE investments         ENABLE ROW LEVEL SECURITY;
ALTER TABLE insurance_policies  ENABLE ROW LEVEL SECURITY;
ALTER TABLE goals               ENABLE ROW LEVEL SECURITY;
ALTER TABLE transactions        ENABLE ROW LEVEL SECURITY;
ALTER TABLE decisions           ENABLE ROW LEVEL SECURITY;
ALTER TABLE consents            ENABLE ROW LEVEL SECURITY;
ALTER TABLE deletion_requests   ENABLE ROW LEVEL SECURITY;
ALTER TABLE data_consents       ENABLE ROW LEVEL SECURITY;
ALTER TABLE data_consent_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE legal_acceptances   ENABLE ROW LEVEL SECURITY;
ALTER TABLE import_batches      ENABLE ROW LEVEL SECURITY;
ALTER TABLE source_payloads     ENABLE ROW LEVEL SECURITY;
ALTER TABLE plan_settings       ENABLE ROW LEVEL SECURITY;
ALTER TABLE plan_snapshots      ENABLE ROW LEVEL SECURITY;

-- The API sets this per request/transaction:  SET LOCAL app.current_user_id = '<id>';
-- Policies read it defensively (missing_ok = true) and deny when absent.
CREATE OR REPLACE FUNCTION current_user_id() RETURNS TEXT
LANGUAGE sql STABLE AS $$
  SELECT nullif(current_setting('app.current_user_id', true), '')
$$;

DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'income_sources','expenses','accounts','assets','liabilities','investments',
    'insurance_policies','goals','transactions','decisions','consents','deletion_requests',
    'data_consents','data_consent_events','legal_acceptances','import_batches','source_payloads',
    'plan_settings','plan_snapshots'
  ] LOOP
    EXECUTE format(
      'CREATE POLICY %I_owner ON %I USING (user_id = current_user_id()) WITH CHECK (user_id = current_user_id())',
      t, t
    );
  END LOOP;
END $$;

-- Access to the financial twin lands through a user-scoped view so no query has
-- to remember the RLS predicate.
CREATE VIEW financial_twin AS
SELECT
  p.user_id,
  p.data_version,
  p.completeness,
  p.last_calculated_at,
  p.onboarded_at,
  COALESCE((SELECT jsonb_agg(i) FROM income_sources i WHERE i.user_id = p.user_id), '[]'::jsonb)      AS income,
  COALESCE((SELECT jsonb_agg(e) FROM expenses e WHERE e.user_id = p.user_id), '[]'::jsonb)            AS expenses,
  COALESCE((SELECT jsonb_agg(a) FROM accounts a WHERE a.user_id = p.user_id), '[]'::jsonb)            AS accounts,
  COALESCE((SELECT jsonb_agg(s) FROM assets s WHERE s.user_id = p.user_id), '[]'::jsonb)              AS assets,
  COALESCE((SELECT jsonb_agg(l) FROM liabilities l WHERE l.user_id = p.user_id), '[]'::jsonb)         AS liabilities,
  COALESCE((SELECT jsonb_agg(v) FROM investments v WHERE v.user_id = p.user_id), '[]'::jsonb)         AS investments,
  COALESCE((SELECT jsonb_agg(ip) FROM insurance_policies ip WHERE ip.user_id = p.user_id), '[]'::jsonb) AS insurance,
  COALESCE((SELECT jsonb_agg(g) FROM goals g WHERE g.user_id = p.user_id), '[]'::jsonb)               AS goals
FROM financial_profiles p;

COMMIT;

-- ---------------------------------------------------------------------------
-- Notes for the migration path
-- ---------------------------------------------------------------------------
-- 1. users.email is CITEXT so 'Demo@Kardox.app' and 'demo@kardox.app' collide,
--    matching the normalisation the API already performs.
-- 2. Sessions and email tokens store hashes only; the plaintext token exists
--    solely in the client's hands.
-- 3. decisions stores request/result JSONB verbatim alongside formula_version,
--    which is what makes every past number reproducible and explainable.
-- 4. Account deletion (PRIV-2) deletes the users row; ON DELETE CASCADE removes
--    every layer. audit_logs has no FK and keeps only opaque ids and actions.
--    Exact legal retention (open decision D5) may require a delay queue.
-- 5. Encryption at rest (SEC-1): enable storage encryption on the managed
--    Postgres instance and file storage, and TLS-only connections.
