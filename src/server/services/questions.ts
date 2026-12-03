import type Database from "better-sqlite3";
import { getDb } from "../db/db";
import type { Question } from "@/lib/contracts/question";
import type { Section } from "@/domain/exam/taxonomy";

export interface StoredQuestion extends Question {
  familySplit: "learning" | "holdout";
}

interface RevRow {
  question_id: string;
  revision: number;
  section: Section;
  topic_id: string;
  difficulty: number;
  stem: string;
  explanation: string;
  correct_option_id: string | null;
  source_refs_json: string;
  review_method: string;
}

export function loadQuestion(d: Database.Database, questionId: string): StoredQuestion | null {
  const q = d.prepare("SELECT current_revision FROM questions WHERE id=?").get(questionId) as { current_revision: number } | undefined;
  if (!q) return null;
  return loadQuestionRevision(d, questionId, q.current_revision);
}

/** Muat revisi tertentu (Brief v1.1 F2): jalur historis attempt memakai pasangan
 * question_id + revision yang tercatat di attempt_items, BUKAN revisi aktif,
 * agar koreksi bank tidak mengubah tampilan/sesi lama secara diam-diam. */
export function loadQuestionRevision(d: Database.Database, questionId: string, revision: number): StoredQuestion | null {
  const q = d.prepare("SELECT * FROM questions WHERE id=?").get(questionId) as
    | { id: string; family_id: string; current_revision: number; status: string }
    | undefined;
  if (!q) return null;
  const fam = d.prepare("SELECT split, origin_type FROM question_families WHERE id=?").get(q.family_id) as
    | { split: "learning" | "holdout"; origin_type: string }
    | undefined;
  const rev = d
    .prepare("SELECT * FROM question_revisions WHERE question_id=? AND revision=?")
    .get(questionId, revision) as RevRow | undefined;
  if (!rev || !fam) return null;
  const opts = d
    .prepare("SELECT option_id, text, score, rationale FROM question_options WHERE question_id=? AND revision=? ORDER BY option_id")
    .all(questionId, revision) as { option_id: string; text: string; score: number | null; rationale: string }[];
  const optionScores: Record<string, number> | null =
    rev.section === "TKP" ? Object.fromEntries(opts.map((o) => [o.option_id, o.score ?? 0])) : null;
  return {
    schemaVersion: 1,
    id: q.id,
    revision: rev.revision,
    section: rev.section,
    topicId: rev.topic_id,
    tags: [],
    difficulty: rev.difficulty as 1 | 2 | 3,
    estimatedSeconds: 60,
    stem: rev.stem,
    options: opts.map((o) => ({ id: o.option_id as Question["options"][number]["id"], text: o.text })),
    correctOptionId: (rev.correct_option_id as Question["correctOptionId"]) ?? null,
    optionScores: optionScores as Question["optionScores"],
    explanation: rev.explanation,
    optionRationales: Object.fromEntries(opts.map((o) => [o.option_id, o.rationale])),
    media: [],
    sourceRefs: JSON.parse(rev.source_refs_json),
    familyId: q.family_id,
    split: fam.split,
    familySplit: fam.split,
    status: q.status as Question["status"],
    reviewMethod: rev.review_method as Question["reviewMethod"],
    ruleVersion: "skd-2026-674",
  };
}

export interface PoolFilter {
  split?: "learning" | "holdout";
  section?: Section;
  topicId?: string;
  excludeFamilyIds?: Set<string>;
}

/** Daftar ID soal approved+aktif yang memenuhi filter (tanpa kunci — kunci dimuat server saat attempt dibuat). */
export function listApprovedIds(d: Database.Database, filter: PoolFilter): { id: string; familyId: string; section: Section; topicId: string; difficulty: number; packageId: string | null }[] {
  const rows = d
    .prepare(
      `SELECT q.id, q.family_id, r.section, r.topic_id, r.difficulty, f.split, f.package_id
       FROM questions q
       JOIN question_revisions r ON r.question_id=q.id AND r.revision=q.current_revision
       JOIN question_families f ON f.id=q.family_id
       WHERE q.status='approved'`,
    )
    .all() as { id: string; family_id: string; section: Section; topic_id: string; difficulty: number; split: string; package_id: string | null }[];
  return rows
    .filter((r) => !filter.split || r.split === filter.split)
    .filter((r) => !filter.section || r.section === filter.section)
    .filter((r) => !filter.topicId || r.topic_id === filter.topicId)
    .filter((r) => !filter.excludeFamilyIds || !filter.excludeFamilyIds.has(r.family_id))
    .map((r) => ({ id: r.id, familyId: r.family_id, section: r.section, topicId: r.topic_id, difficulty: r.difficulty, packageId: r.package_id }));
}

export function poolCounts(d: Database.Database = getDb()): Record<string, number> {
  const rows = d
    .prepare(
      `SELECT f.split, r.section, COUNT(*) as n FROM questions q
       JOIN question_revisions r ON r.question_id=q.id AND r.revision=q.current_revision
       JOIN question_families f ON f.id=q.family_id WHERE q.status='approved' GROUP BY f.split, r.section`,
    )
    .all() as { split: string; section: string; n: number }[];
  const out: Record<string, number> = {};
  for (const r of rows) out[`${r.split}:${r.section}`] = r.n;
  return out;
}
