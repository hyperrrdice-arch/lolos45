import fs from "node:fs";
import { createDb } from "../../src/server/db/db";

// Menerapkan verdict review substantif JalurASN (scripts/review/verdicts.jsonl)
// ke database: status soal, review_method/status revisi, split family, dan satu
// baris reviews per soal — pola yang sama dengan PATCH /admin/questions/[id]/review.
// Idempoten: baris reviews memakai id deterministik revjal_<questionId>;
// menjalankan ulang skrip ini menghasilkan keadaan akhir yang sama.
type Verdict = { id: string; decision: "approved" | "rejected"; split?: "learning" | "holdout"; note: string };

const db = createDb(process.env.DATABASE_PATH || "./data/lolos45.sqlite");
const verdicts: Verdict[] = fs
  .readFileSync(new URL("./verdicts.jsonl", import.meta.url), "utf8")
  .split("\n")
  .filter(Boolean)
  .map((l) => JSON.parse(l) as Verdict);

const now = new Date().toISOString();
let applied = 0;
let skipped = 0;
const tx = db.transaction((v: Verdict) => {
  const q = db.prepare("SELECT id, family_id, current_revision, status FROM questions WHERE id=?").get(v.id) as
    | { id: string; family_id: string; current_revision: number; status: string }
    | undefined;
  if (!q) throw new Error(`Soal tidak ditemukan di DB: ${v.id}`);
  const target = v.decision;
  const reviewId = `revjal_${v.id}`;
  const already = db.prepare("SELECT id FROM reviews WHERE id=?").get(reviewId);
  if (already && q.status === target) {
    skipped++;
    return;
  }
  db.prepare("UPDATE questions SET status=? WHERE id=?").run(target, v.id);
  db.prepare("UPDATE question_revisions SET review_method='ai_assisted', review_status=? WHERE question_id=? AND revision=?").run(
    target,
    v.id,
    q.current_revision,
  );
  if (target === "approved") {
    if (!v.split) throw new Error(`Verdict approved tanpa split: ${v.id}`);
    db.prepare("UPDATE question_families SET split=? WHERE id=?").run(v.split, q.family_id);
  }
  db.prepare("DELETE FROM reviews WHERE id=?").run(reviewId);
  db.prepare(
    "INSERT INTO reviews(id, question_id, revision, reviewer_type, verdict, evidence, created_at) VALUES (?,?,?,?,?,?,?)",
  ).run(reviewId, v.id, q.current_revision, "ai", target, `Review substantif JalurASN (ai_assisted, 2026-12-01): ${v.note}`, now);
  applied++;
});
for (const v of verdicts) tx(v);

const pool = db
  .prepare(
    `SELECT r.section, f.split, COUNT(*) n FROM questions q
     JOIN question_revisions r ON r.question_id=q.id AND r.revision=q.current_revision
     JOIN question_families f ON f.id=q.family_id
     WHERE q.status='approved' GROUP BY r.section, f.split ORDER BY r.section, f.split`,
  )
  .all();
console.log(`Verdict diterapkan: ${applied}, dilewati (sudah sesuai): ${skipped}, total verdict: ${verdicts.length}`);
console.log("Bank approved sekarang:", JSON.stringify(pool));
