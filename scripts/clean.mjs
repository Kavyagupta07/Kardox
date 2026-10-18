import { rmSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

const targets = [
  "node_modules",
  "apps/api/dist",
  "apps/web/dist",
  "packages/shared-types/dist",
  "packages/financial-engine/dist",
  "packages/scenario-engine/dist",
  "packages/validation/dist",
];

for (const t of targets) {
  const p = join(root, t);
  if (existsSync(p)) {
    rmSync(p, { recursive: true, force: true });
    console.log("removed", t);
  }
}
