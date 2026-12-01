import "server-only";
import Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";

// Koneksi SQLite tunggal (PRD §6): WAL + foreign keys + busy_timeout.
let db: Database.Database | null = null;

export function dbPath(): string {
  return process.env.DATABASE_PATH || "./data/lolos45.sqlite";
}

export function getDb(): Database.Database {
  if (db) return db;
  const p = dbPath();
  if (p !== ":memory:") fs.mkdirSync(path.dirname(path.resolve(p)), { recursive: true });
  db = new Database(p);
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");
  db.pragma("busy_timeout = 5000");
  migrate(db);
  return db;
}

export function createDb(p: string): Database.Database {
  const d = new Database(p);
  d.pragma("journal_mode = WAL");
  d.pragma("foreign_keys = ON");
  d.pragma("busy_timeout = 5000");
  migrate(d);
  return d;
}

export function migrate(d: Database.Database): void {
  d.exec(`CREATE TABLE IF NOT EXISTS schema_migrations (version INTEGER PRIMARY KEY, applied_at TEXT NOT NULL)`);
  const dir = path.join(process.cwd(), "src/db/migrations");
  const files = fs
    .readdirSync(dir)
    .filter((f) => f.endsWith(".sql"))
    .sort();
  for (const f of files) {
    const version = parseInt(f.split("_")[0], 10);
    const applied = d.prepare("SELECT version FROM schema_migrations WHERE version=?").get(version);
    if (applied) continue;
    const sql = fs.readFileSync(path.join(dir, f), "utf8");
    d.transaction(() => {
      d.exec(sql);
      d.prepare("INSERT INTO schema_migrations(version, applied_at) VALUES (?,?)").run(version, new Date().toISOString());
    })();
  }
}

/** Untuk pengujian: tutup dan reset singleton. */
export function closeDb(): void {
  db?.close();
  db = null;
}
