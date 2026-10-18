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
  llm: {
    apiKey: process.env.LLM_API_KEY ?? null,
    model: process.env.LLM_MODEL ?? null,
  },
} as const;
