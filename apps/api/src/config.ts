import { resolve } from "node:path";

function int(value: string | undefined, fallback: number): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export const config = {
  port: int(process.env.PORT, 4000),
  nodeEnv: process.env.NODE_ENV ?? "development",
  isProduction: process.env.NODE_ENV === "production",
  dataFile: resolve(
    process.cwd(),
    process.env.DATA_FILE ?? "./data/db.json",
  ),
  sessionTtlHours: int(process.env.SESSION_TTL_HOURS, 168),
  appOrigins: (process.env.APP_ORIGIN ?? "http://localhost:5173")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean),
  /**
   * 32-byte key (base64) for sealing raw uploads in the source-payload store.
   * Must come from the environment or a secrets manager (SEC-4). When unset in
   * development a random per-process key is used, so stored payloads become
   * unreadable after a restart; that is acceptable because they are only
   * kept for audit and re-processing.
   */
  payloadKeyBase64: process.env.PAYLOAD_ENCRYPTION_KEY ?? null,
  /** Retention for raw uploads, days (PRIV-3). Pending counsel, open decision D5. */
  payloadRetentionDays: int(process.env.PAYLOAD_RETENTION_DAYS, 30),
  llm: {
    apiKey: process.env.LLM_API_KEY ?? null,
    model: process.env.LLM_MODEL ?? null,
  },
} as const;
