import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";
import { createHash } from "node:crypto";

// restore:verify -- <backupDir> — verifikasi backup di DB sementara: checksum, integrity_check,
// jumlah baris tabel inti. TIDAK menimpa database aktif.
const dir = process.argv[2] || process.argv[3];
if (!dir) {
  console.error("Pemakaian: npm run restore:verify -- <direktori-backup>");
  process.exit(2);
}
const dbFile = path.join(dir, "lolos45.sqlite");
const manifest = JSON.parse(fs.readFileSync(path.join(dir, "manifest.json"), "utf8")) as { dbSha256: string };
const actual = createHash("sha256").update(fs.readFileSync(dbFile)).digest("hex");
if (actual !== manifest.dbSha256) {
  console.error("Checksum tidak cocok");
  process.exit(1);
}
const db = new Database(dbFile, { readonly: true });
const integrity = db.pragma("integrity_check", { simple: true });
const counts: Record<string, number> = {};
for (const t of ["users", "questions", "attempts", "plans"]) {
  counts[t] = (db.prepare(`SELECT COUNT(*) as n FROM ${t}`).get() as { n: number }).n;
}
console.log(JSON.stringify({ checksumOk: true, integrity, counts }, null, 2));
if (integrity !== "ok") process.exit(1);
