import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { createRequire } from "node:module";

type SqlValue = string | number | bigint | null;
type StateStatement = {
  get(...values: SqlValue[]): Record<string, SqlValue> | undefined;
  run(...values: SqlValue[]): { lastInsertRowid: number | bigint };
};
export type StateDatabase = { exec(sql: string): unknown; prepare(sql: string): StateStatement; close(): void };

export function openStateDatabaseRuntime(filename: string): StateDatabase {
  const require = createRequire(import.meta.url);
  if (process.versions.bun) {
    const { Database } = require("bun:sqlite") as { Database: new (name: string, options: { create: boolean }) => StateDatabase };
    return new Database(filename, { create: true });
  }
  const { DatabaseSync } = require("node:sqlite") as { DatabaseSync: new (name: string) => StateDatabase };
  return new DatabaseSync(filename);
}

function stableValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(stableValue);
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0).map(([k, v]) => [k, stableValue(v)]));
  }
  return value;
}

export function authoritativeStateHashRuntime(value: unknown): string {
  return createHash("sha256").update(JSON.stringify(stableValue(value))).digest("hex");
}

/** One commit contains all durable records. Original JSON files are migration backups. */
export class ServerStateStore {
  private db: StateDatabase;

  constructor(dataDir: string, legacyFiles: readonly string[]) {
    fs.mkdirSync(dataDir, { recursive: true, mode: 0o700 });
    this.db = openStateDatabaseRuntime(path.join(dataDir, "world.sqlite"));
    fs.chmodSync(path.join(dataDir, "world.sqlite"), 0o600);
    this.db.exec("PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA busy_timeout=5000;");
    this.db.exec("CREATE TABLE IF NOT EXISTS records (name TEXT PRIMARY KEY, json TEXT NOT NULL); CREATE TABLE IF NOT EXISTS metadata (name TEXT PRIMARY KEY, value TEXT NOT NULL); CREATE TABLE IF NOT EXISTS checkpoints (seq INTEGER PRIMARY KEY AUTOINCREMENT, tick INTEGER NOT NULL, command_json TEXT NOT NULL, state_hash TEXT NOT NULL, state_json TEXT NOT NULL);");
    if (!this.db.prepare("SELECT value FROM metadata WHERE name='json_migrated'").get()) {
      this.db.exec("BEGIN IMMEDIATE");
      try {
        const insert = this.db.prepare("INSERT INTO records(name,json) VALUES (?,?)");
        for (const file of legacyFiles) {
          if (!fs.existsSync(file)) continue;
          // Fail closed on corrupt legacy saves instead of silently replacing progress.
          const json = JSON.stringify(JSON.parse(fs.readFileSync(file, "utf8")));
          insert.run(path.basename(file), json);
        }
        this.db.prepare("INSERT INTO metadata VALUES ('json_migrated','1')").run();
        this.db.exec("COMMIT");
      } catch (error) {
        this.db.exec("ROLLBACK");
        throw error;
      }
    }
  }

  read<T>(file: string, fallback: T, validate: (value: unknown) => T | null | undefined): T {
    const row = this.db.prepare("SELECT json FROM records WHERE name=?").get(path.basename(file));
    if (!row) return fallback;
    const value = validate(JSON.parse(String(row.json)));
    if (value == null) throw new Error(`Invalid persisted state: ${path.basename(file)}`);
    return value;
  }

  commit(records: Record<string, unknown>, authoritative: unknown, tick: number, command: unknown = null): { seq: number; hash: string } {
    const hash = authoritativeStateHashRuntime(authoritative);
    // Serialize before beginning the transaction: serialization failures cannot partially write.
    const rows = Object.entries(records).map(([file, value]): [string, string] => {
      const json = JSON.stringify(value);
      if (json === undefined) throw new Error(`Undefined state record: ${file}`);
      return [path.basename(file), json];
    });
    const stateJson = JSON.stringify(authoritative);
    const commandJson = JSON.stringify(command);
    this.db.exec("BEGIN IMMEDIATE");
    try {
      const insert = this.db.prepare("INSERT INTO records VALUES (?,?) ON CONFLICT(name) DO UPDATE SET json=excluded.json WHERE records.json<>excluded.json");
      for (const [name, json] of rows) insert.run(name, json);
      const result = this.db.prepare("INSERT INTO checkpoints(tick,command_json,state_hash,state_json) VALUES (?,?,?,?)").run(tick, commandJson, hash, stateJson);
      const seq = Number(result.lastInsertRowid);
      const limit = Math.max(2, Number.parseInt(process.env.VM_NET_CHECKPOINT_LIMIT || "256", 10) || 256);
      this.db.prepare("DELETE FROM checkpoints WHERE seq<=?").run(seq - limit);
      this.db.exec("COMMIT");
      return { seq, hash };
    } catch (error) {
      this.db.exec("ROLLBACK");
      throw error;
    }
  }

  latest(): { seq: number; hash: string; state: unknown } | null {
    const row = this.db.prepare("SELECT seq,state_hash,state_json FROM checkpoints ORDER BY seq DESC LIMIT 1").get();
    return row ? { seq: Number(row.seq), hash: String(row.state_hash), state: JSON.parse(String(row.state_json)) } : null;
  }

  close(): void { this.db.close(); }
}
