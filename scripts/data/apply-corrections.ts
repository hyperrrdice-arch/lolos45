import fs from "node:fs";
import { createHash } from "node:crypto";
import { createDb } from "../../src/server/db/db";
import { contentHash } from "../../src/server/services/importer";
import type { Question } from "../../src/lib/contracts/question";

// Jalur koreksi terkontrol (Brief v1.1, bab Bank soal — "Revisi soal dan riwayat").
// Untuk setiap ID pada manifes koreksi: bandingkan isi revisi aktif di DB dengan
// berkas approved terbaru. Bila berbeda, publikasikan revisi baru (transaksional),
// tandai revisi lama sebagai cacat, beri penanda kualitas pada attempt yang
// memakainya, dan catat bukti review. Idempoten: hash sama = tanpa perubahan.
// Konflik: nomor revisi tujuan sudah terisi isi berbeda -> batch berhenti.
//
// Pakai: DATABASE_PATH=/path/db.sqlite npx tsx scripts/data/apply-corrections.ts [--dry-run]

const REASONS: Record<string, string> = {};
for (let i = 1; i <= 12; i++)
  REASONS[`gen-tiu-hitung-${String(i).padStart(3, "0")}`] =
    "Kunci persen memakai pembulatan tanpa instruksi (mis. 29% x 178 = 51,62 dikunci 52). Diganti parameter eksak.";
for (const i of [1, 3, 5, 7, 9, 11])
  REASONS[`gen-tiu-cerita-${String(i).padStart(3, "0")}`] =
    "Kunci kerja-bersama memakai pembulatan satu desimal tanpa instruksi dengan tanda sama dengan. Diganti pasangan eksak.";
REASONS["gen-tiu-figural-analogi-005"] =
  "Kunci rotasi 90° searah jarum jam salah (dikunci ↓, yang benar ↑). Kunci dihitung dari tabel arah.";

const dryRun = process.argv.includes("--dry-run");

function fullHash(parts: unknown): string {
  return createHash("sha256").update(JSON.stringify(parts)).digest("hex");
}

function main() {
  const db = createDb(process.env.DATABASE_PATH || "./data/lolos45.sqlite");
  const lines = fs.readFileSync("data/approved/generated-tiu.jsonl", "utf8").trim().split("\n");
  const targets = new Map<string, Question>();
  for (const line of lines) {
    const q = JSON.parse(line) as Question;
    if (REASONS[q.id]) targets.set(q.id, q);
  }
  const missing = Object.keys(REASONS).filter((id) => !targets.has(id));
  if (missing.length) throw new Error(`ID koreksi tidak ada di berkas approved: ${missing.join(", ")}`);

  let corrected = 0;
  let skipped = 0;
  let flaggedAttempts = 0;
  const now = new Date().toISOString();

  for (const [id, q] of targets) {
    const qrow = db.prepare("SELECT current_revision, status FROM questions WHERE id=?").get(id) as
      | { current_revision: number; status: string }
      | undefined;
    if (!qrow) throw new Error(`Soal ${id} tidak ada di DB`);
    const cur = qrow.current_revision;
    const revRow = db
      .prepare("SELECT stem, explanation, correct_option_id FROM question_revisions WHERE question_id=? AND revision=?")
      .get(id, cur) as { stem: string; explanation: string; correct_option_id: string | null };
    const optRows = db
      .prepare("SELECT option_id, text, score, rationale FROM question_options WHERE question_id=? AND revision=? ORDER BY option_id")
      .all(id, cur) as { option_id: string; text: string; score: number | null; rationale: string }[];
    const dbHash = fullHash({
      stem: revRow.stem, explanation: revRow.explanation, correct: revRow.correct_option_id,
      options: optRows.map((o) => [o.option_id, o.text, o.score, o.rationale]),
    });
    const targetHash = fullHash({
      stem: q.stem, explanation: q.explanation, correct: q.correctOptionId,
      options: q.options.map((o) => [o.id, o.text, q.optionScores ? q.optionScores[o.id] ?? null : null, q.optionRationales[o.id] ?? ""]),
    });
    if (dbHash === targetHash) {
      skipped++;
      continue;
    }
    const target = cur + 1;
    const existingTarget = db
      .prepare("SELECT content_hash FROM question_revisions WHERE question_id=? AND revision=?")
      .get(id, target) as { content_hash: string } | undefined;
    if (existingTarget && existingTarget.content_hash !== contentHash(q)) {
      throw new Error(`KONFLIK: ${id} revisi ${target} sudah terisi isi berbeda. Batch dihentikan.`);
    }
    if (dryRun) {
      console.log(`[dry-run] ${id}: revisi ${cur} -> ${target}`);
      corrected++;
      continue;
    }
    db.transaction(() => {
      if (!existingTarget) {
        db.prepare(
          `INSERT INTO question_revisions(question_id, revision, section, topic_id, difficulty, stem, explanation, correct_option_id, source_refs_json, review_method, review_status, rule_version, content_hash)
           VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        ).run(
          id, target, q.section, q.topicId, q.difficulty, q.stem, q.explanation, q.correctOptionId,
          JSON.stringify(q.sourceRefs), q.reviewMethod, "approved", q.ruleVersion, contentHash(q),
        );
        for (const o of q.options) {
          db.prepare("INSERT INTO question_options(question_id, revision, option_id, text, score, rationale) VALUES (?,?,?,?,?,?)").run(
            id, target, o.id, o.text, q.optionScores ? q.optionScores[o.id] ?? null : null, q.optionRationales[o.id] ?? "",
          );
        }
      }
      db.prepare("UPDATE questions SET current_revision=? WHERE id=?").run(target, id);
      db.prepare("INSERT OR IGNORE INTO defective_revisions(question_id, revision, reason, marked_at) VALUES (?,?,?,?)").run(
        id, cur, REASONS[id], now,
      );
      db.prepare(
        "INSERT OR IGNORE INTO reviews(id, question_id, revision, reviewer_type, verdict, evidence, created_at) VALUES (?,?,?,?,?,?,?)",
      ).run(
        `revcorr_${id}_r${target}`, id, target, "ai_assisted", "approved",
        `Koreksi Brief v1.1 F2 atas revisi ${cur}: ${REASONS[id]} Bukti: uji solver independen tests/unit/generator.test.ts.`, now,
      );
      const flagged = db
        .prepare(
          `UPDATE attempts SET quality_flag='defective_revision'
           WHERE quality_flag IS NULL AND id IN (SELECT attempt_id FROM attempt_items WHERE question_id=? AND revision=?)`,
        )
        .run(id, cur);
      flaggedAttempts += flagged.changes;
    })();
    corrected++;
    console.log(`${id}: revisi ${cur} -> ${target} (revisi ${cur} ditandai cacat)`);
  }
  console.log(JSON.stringify({ corrected, skipped, flaggedAttempts, dryRun }));
}

main();
