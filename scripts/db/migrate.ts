import { createDb } from "../../src/server/db/db";

// db:migrate — jalankan migrasi yang belum diterapkan.
const db = createDb(process.env.DATABASE_PATH || "./data/lolos45.sqlite");
const rows = db.prepare("SELECT version, applied_at FROM schema_migrations ORDER BY version").all();
console.log(JSON.stringify({ migrations: rows }, null, 2));
