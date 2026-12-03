import fs from "node:fs";
import path from "node:path";
import { createDb } from "../../src/server/db/db";
import { insertQuestion } from "../../src/server/services/importer";
import { validateQuestion } from "../../src/lib/contracts/question";

// data:import-private — jalur impor PRIVAT untuk paket CAT (Brief v1.1 F4).
// Membaca *.jsonl dari direktori DI LUAR repo yang diberikan sebagai argumen.
// Berkas paket tidak pernah masuk repo publik / image Docker. Syarat keras:
// split=holdout, tag pkg:<id>, status=approved. Idempoten (id sudah ada dilewati).
const dir = process.argv[2];
if (!dir) {
  console.error("Pakai: npm run data:import-private -- <direktori-paket>");
  process.exit(2);
}
const db = createDb(process.env.DATABASE_PATH || "./data/lolos45.sqlite");
const files = fs.readdirSync(dir).filter((f) => f.endsWith(".jsonl")).sort();
if (!files.length) {
  console.error(`Tidak ada .jsonl di ${dir}`);
  process.exit(2);
}
let inserted = 0;
let skipped = 0;
let invalid = 0;
db.transaction(() => {
  for (const file of files) {
    const lines = fs.readFileSync(path.join(dir, file), "utf8").split("\n").filter((l) => l.trim());
    for (const line of lines) {
      const parsed = validateQuestion(JSON.parse(line));
      if (!parsed.ok || !parsed.value) {
        invalid++;
        console.error(`INVALID ${file}: ${parsed.issues.map((i) => i.message).join("; ")}`);
        continue;
      }
      const q = parsed.value;
      if (q.split !== "holdout" || q.status !== "approved" || !q.tags.some((t) => t.startsWith("pkg:"))) {
        invalid++;
        console.error(`DITOLAK ${q.id}: paket privat wajib split=holdout, status=approved, dan bertag pkg:<id>`);
        continue;
      }
      const exists = db.prepare("SELECT id FROM questions WHERE id=?").get(q.id);
      if (exists) {
        skipped++;
        continue;
      }
      insertQuestion(db, q);
      inserted++;
    }
  }
})();
console.log(JSON.stringify({ files, inserted, skipped, invalid }));
if (invalid > 0) process.exit(1);
