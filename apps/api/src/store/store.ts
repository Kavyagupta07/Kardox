import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { dirname } from "node:path";
import { createEmptyDb, type Db } from "./db.js";
import { migrate } from "./migrate.js";

/**
 * A deliberately simple, swappable persistence layer for the Phase 1
 * prototype. It persists the whole database as JSON so the app runs with zero
 * external services. The shape mirrors the PostgreSQL schema in
 * database/schema.sql, so swapping in a real repository later is mechanical.
 */
export class Store {
  private db: Db;
  private readonly file: string | null;
  private dirty = false;

  constructor(file: string | null) {
    this.file = file;
    const { db, migrated } = this.load();
    this.db = db;
    // Save a migrated store straight away so ids assigned during migration
    // stay the same across restarts.
    if (migrated) this.persist();
  }

  private load(): { db: Db; migrated: boolean } {
    if (!this.file) return { db: createEmptyDb(), migrated: false };
    try {
      if (existsSync(this.file)) {
        const raw = JSON.parse(readFileSync(this.file, "utf8")) as Partial<Db>;
        const db = migrate(raw);
        return { db, migrated: raw.version !== db.version };
      }
    } catch {
      // Corrupt or unreadable store: start clean rather than crash the API.
    }
    return { db: createEmptyDb(), migrated: false };
  }

  private persist(): void {
    if (!this.file) return;
    mkdirSync(dirname(this.file), { recursive: true });
    writeFileSync(this.file, JSON.stringify(this.db, null, 2), "utf8");
  }

  read(): Db {
    return this.db;
  }

  /** Mutate the database inside a callback and persist once. */
  update<T>(fn: (db: Db) => T): T {
    const result = fn(this.db);
    this.dirty = true;
    this.persist();
    return result;
  }

  reset(): void {
    this.db = createEmptyDb();
    this.persist();
  }

  get isDirty(): boolean {
    return this.dirty;
  }
}
