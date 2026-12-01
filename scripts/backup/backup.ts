import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { getDb } from "../../src/server/db/db";

// backup — SQLite online backup (VACUUM INTO) + salinan manifest/media + checksum SHA256 (PRD §11).
async function main() {
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const dir = path.resolve("data/backups", stamp);
  fs.mkdirSync(dir, { recursive: true });
  const dbFile = path.join(dir, "lolos45.sqlite");
  const db = getDb();
  db.exec(`VACUUM INTO '${dbFile.replace(/'/g, "''")}'`);
  const extras: string[] = [];
  for (const rel of ["data/manifests", "data/licenses", "data/approved", "src/db/migrations"]) {
    if (fs.existsSync(rel)) {
      const dest = path.join(dir, rel);
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      fs.cpSync(rel, dest, { recursive: true });
      extras.push(rel);
    }
  }
  const hash = createHash("sha256").update(fs.readFileSync(dbFile)).digest("hex");
  fs.writeFileSync(path.join(dir, "manifest.json"), JSON.stringify({ createdAt: new Date().toISOString(), dbSha256: hash, extras }, null, 2));
  console.log(JSON.stringify({ backupDir: dir, dbSha256: hash }, null, 2));
}
main();
