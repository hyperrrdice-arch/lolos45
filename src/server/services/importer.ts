import type Database from "better-sqlite3";
import { createHash } from "node:crypto";
import { validateQuestion, type Question } from "@/lib/contracts/question";
import { checkDuplicate, exactHash } from "@/domain/content/dedup";
import { loadQuestion } from "./questions";
import { newId } from "../auth/password";

// Importer (PRD §5.2): dry-run/preview dulu, commit hanya draft yang valid.
// Idempoten berdasar id soal + content hash.
export interface ImportPreview {
  runId: string;
  total: number;
  valid: number;
  invalid: number;
  duplicates: number;
  conflicts: number;
  rows: { index: number; id: string | null; ok: boolean; issues: string[]; duplicateOf?: string | null }[];
}

const previews = new Map<string, { questions: Question[]; userId: string }>();

export function previewImport(d: Database.Database, userId: string, jsonl: string): ImportPreview {
  const lines = jsonl.split("\n").filter((l) => l.trim().length);
  if (lines.length > 5000) throw new Error("Terlalu banyak baris (maks 5000 per impor)");
  const runId = newId("imp_");
  const rows: ImportPreview["rows"] = [];
  const validQuestions: Question[] = [];
  const existingIds = d.prepare("SELECT id FROM questions").all() as { id: string }[];
  const existing: Question[] = [];
  const hashIndex = new Map<string, Question>();
  for (const r of existingIds) {
    const q = loadQuestion(d, r.id);
    if (q) {
      existing.push(q);
      hashIndex.set(exactHash(q), q);
    }
  }
  let duplicates = 0;
  let conflicts = 0;
  lines.forEach((line, i) => {
    let parsed: unknown;
    try {
      parsed = JSON.parse(line);
    } catch {
      rows.push({ index: i, id: null, ok: false, issues: ["JSON tidak valid"] });
      return;
    }
    const v = validateQuestion(parsed);
    if (!v.ok || !v.value) {
      rows.push({ index: i, id: (parsed as { id?: string })?.id ?? null, ok: false, issues: v.issues.map((x) => `${x.code}: ${x.message}`) });
      return;
    }
    const dup = checkDuplicate(v.value, [...existing, ...validQuestions], hashIndex);
    if (dup.exactDuplicateOf) {
      duplicates++;
      if (dup.conflictingAnswer) conflicts++;
      rows.push({ index: i, id: v.value.id, ok: false, issues: [`Duplikat eksak dari ${dup.exactDuplicateOf}${dup.conflictingAnswer ? " dengan kunci berbeda (konflik — karantina)" : ""}`], duplicateOf: dup.exactDuplicateOf });
      return;
    }
    if (dup.nearDuplicateOf) {
      rows.push({ index: i, id: v.value.id, ok: true, issues: [`Near-duplicate dari ${dup.nearDuplicateOf} — wajib ditinjau manual`], duplicateOf: dup.nearDuplicateOf });
    } else {
      rows.push({ index: i, id: v.value.id, ok: true, issues: [] });
    }
    validQuestions.push(v.value);
    hashIndex.set(exactHash(v.value), v.value);
  });
  previews.set(runId, { questions: validQuestions, userId });
  d.prepare("INSERT INTO import_runs(id, parser_version, counts_json, status, created_at) VALUES (?,?,?, 'preview', ?)").run(
    runId, "importer-1", JSON.stringify({ total: lines.length, valid: validQuestions.length }), new Date().toISOString(),
  );
  return {
    runId,
    total: lines.length,
    valid: validQuestions.length,
    invalid: rows.filter((r) => !r.ok).length,
    duplicates,
    conflicts,
    rows,
  };
}

export function commitImport(d: Database.Database, runId: string): { inserted: number; skippedExisting: number } {
  const preview = previews.get(runId);
  if (!preview) throw new Error("Preview tidak ditemukan atau sudah kedaluwarsa. Jalankan preview lagi.");
  let inserted = 0;
  let skipped = 0;
  d.transaction(() => {
    for (const q of preview.questions) {
      const exists = d.prepare("SELECT id FROM questions WHERE id=?").get(q.id);
      if (exists) {
        skipped++;
        continue;
      }
      insertQuestion(d, q);
      inserted++;
    }
    d.prepare("UPDATE import_runs SET status='committed' WHERE id=?").run(runId);
  })();
  previews.delete(runId);
  return { inserted, skippedExisting: skipped };
}

export function contentHash(q: Question): string {
  return createHash("sha256")
    .update(JSON.stringify({ stem: q.stem, options: q.options, correctOptionId: q.correctOptionId, optionScores: q.optionScores, topicId: q.topicId }))
    .digest("hex");
}

export function insertQuestion(d: Database.Database, q: Question): void {
  // Brief v1.1 F4: tag "pkg:<id>" menandai famili sebagai bagian paket privat.
  const pkgTag = q.tags.find((t) => t.startsWith("pkg:"));
  const packageId = pkgTag ? pkgTag.slice(4) : null;
  d.prepare("INSERT OR IGNORE INTO question_families(id, split, origin_type, fingerprint, package_id) VALUES (?,?,?,?,?)").run(
    q.familyId, q.split, q.sourceRefs[0]?.sourceId ?? "unknown", contentHash(q).slice(0, 16), packageId,
  );
  if (packageId) {
    d.prepare("UPDATE question_families SET package_id=? WHERE id=? AND package_id IS NULL").run(packageId, q.familyId);
  }
  d.prepare("INSERT INTO questions(id, family_id, current_revision, status) VALUES (?,?,?,?)").run(q.id, q.familyId, q.revision, q.status);
  d.prepare(
    `INSERT INTO question_revisions(question_id, revision, section, topic_id, difficulty, stem, explanation, correct_option_id, source_refs_json, review_method, review_status, rule_version, content_hash)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`,
  ).run(
    q.id, q.revision, q.section, q.topicId, q.difficulty, q.stem, q.explanation, q.correctOptionId,
    JSON.stringify(q.sourceRefs), q.reviewMethod, q.status, q.ruleVersion, contentHash(q),
  );
  for (const o of q.options) {
    d.prepare("INSERT INTO question_options(question_id, revision, option_id, text, score, rationale) VALUES (?,?,?,?,?,?)").run(
      q.id, q.revision, o.id, o.text, q.optionScores ? q.optionScores[o.id] ?? null : null, q.optionRationales[o.id] ?? "",
    );
  }
}

export function bankQuality(d: Database.Database) {
  const byStatus = d.prepare("SELECT status, COUNT(*) as n FROM questions GROUP BY status").all() as { status: string; n: number }[];
  const byTopic = d
    .prepare(
      `SELECT r.topic_id, f.split, COUNT(*) as n FROM questions q
       JOIN question_revisions r ON r.question_id=q.id AND r.revision=q.current_revision
       JOIN question_families f ON f.id=q.family_id WHERE q.status='approved' GROUP BY r.topic_id, f.split`,
    )
    .all() as { topic_id: string; split: string; n: number }[];
  const bySection = d
    .prepare(
      `SELECT r.section, f.split, COUNT(*) as n FROM questions q
       JOIN question_revisions r ON r.question_id=q.id AND r.revision=q.current_revision
       JOIN question_families f ON f.id=q.family_id WHERE q.status='approved' GROUP BY r.section, f.split`,
    )
    .all() as { section: string; split: string; n: number }[];
  const families = d.prepare("SELECT COUNT(*) as n FROM question_families").get() as { n: number };
  // Cek kebocoran holdout: famili yang muncul di kedua split (seharusnya mustahil — famili punya satu split).
  const leakage = d
    .prepare(
      `SELECT COUNT(*) as n FROM (
         SELECT family_id FROM questions q JOIN question_families f ON f.id=q.family_id GROUP BY family_id HAVING COUNT(DISTINCT f.split) > 1
       )`,
    )
    .get() as { n: number };
  return { byStatus, byTopic, bySection, families: families.n, holdoutLeakage: leakage.n };
}
