import type Database from "better-sqlite3";
import { TOPICS, type Section } from "@/domain/exam/taxonomy";
import { computeMastery, topicPriority, reasonCodesFor, TARGET_SECONDS, type Encounter } from "@/domain/learning/mastery";
import { localDateString, diffLocalDays } from "@/domain/learning/dates";
import { dueReviewSelection } from "./attempts";

/**
 * Statistik topik diturunkan dari pertemuan pertama per famili (PRD §4.2):
 * hanya attempt yang sudah dicek (practice) atau difinalkan, item tidak invalid,
 * dan jawaban dengan hint sebelum submit dikeluarkan dari sampel penguasaan mandiri.
 */
export function topicStats(d: Database.Database, userId: string) {
  const rows = d
    .prepare(
      `SELECT ai.family_id, ai.scoring_snapshot_json, r.selected_option_id, r.hint_used, r.earned_points,
              a.started_at, a.id as attempt_id
       FROM attempt_items ai
       JOIN attempts a ON a.id = ai.attempt_id
       JOIN responses r ON r.attempt_id = ai.attempt_id AND r.position = ai.position
       WHERE a.user_id = ? AND r.earned_points IS NOT NULL AND (r.checked = 1 OR a.status IN ('submitted','expired'))
         AND NOT EXISTS (SELECT 1 FROM defective_revisions dr WHERE dr.question_id = ai.question_id AND dr.revision = ai.revision)
       ORDER BY a.started_at ASC`,
    )
    .all(userId) as {
    family_id: string;
    scoring_snapshot_json: string;
    selected_option_id: string | null;
    hint_used: number;
    earned_points: number;
    started_at: string;
  }[];
  const today = localDateString();
  const firstByFamily = new Map<string, (typeof rows)[number]>();
  for (const r of rows) if (!firstByFamily.has(r.family_id)) firstByFamily.set(r.family_id, r);

  const perTopic = new Map<string, { encounters: Encounter[]; medianSeconds: number | null; lastTested: string | null }>();
  for (const t of TOPICS) perTopic.set(t.id, { encounters: [], medianSeconds: null, lastTested: null });
  for (const r of firstByFamily.values()) {
    const scoring = JSON.parse(r.scoring_snapshot_json) as { topicId: string; section: Section };
    const entry = perTopic.get(scoring.topicId);
    if (!entry) continue;
    if (r.hint_used === 1) continue; // hint sebelum submit: keluar dari sampel
    const ageDays = Math.max(0, diffLocalDays(r.started_at.slice(0, 10), today));
    entry.encounters.push({ fraction: r.earned_points / 5, ageDays });
    entry.lastTested = r.started_at;
  }

  // Brief v1.1 F3: jumlah jatuh tempo per topik berasal dari seleksi antrean
  // yang sama dengan /reviews/due dan sesi review (attempts.dueReviewSelection).
  const selection = dueReviewSelection(d, userId, today);
  const dueByTopic = new Map<string, number>();
  const topicOf = d.prepare(
    "SELECT r.topic_id FROM question_revisions r JOIN questions q ON q.id=r.question_id AND q.current_revision=r.revision WHERE r.question_id=?",
  );
  for (const qid of selection.questionIds) {
    const t = topicOf.get(qid) as { topic_id: string } | undefined;
    if (t) dueByTopic.set(t.topic_id, (dueByTopic.get(t.topic_id) ?? 0) + 1);
  }
  // CAT fresh terakhir: cek kegagalan ambang per seksi untuk pengali prioritas.
  const lastCat = d
    .prepare("SELECT score_snapshot_json FROM attempts WHERE user_id=? AND mode IN ('cat','diagnostic') AND freshness='fresh' AND quality_flag IS NULL AND score_snapshot_json IS NOT NULL ORDER BY started_at DESC LIMIT 1")
    .get(userId) as { score_snapshot_json: string } | undefined;
  const sectionGap = new Set<Section>();
  if (lastCat) {
    const snap = JSON.parse(lastCat.score_snapshot_json) as { bySection: Record<Section, number> };
    const th = { TWK: 65, TIU: 80, TKP: 166 } as Record<Section, number>;
    (Object.keys(th) as Section[]).forEach((s) => {
      if (snap.bySection[s] < th[s]) sectionGap.add(s);
    });
  }

  return TOPICS.map((t) => {
    const entry = perTopic.get(t.id)!;
    const mastery = computeMastery(entry.encounters);
    const overdue = dueByTopic.get(t.id) ?? 0;
    const target = TARGET_SECONDS[t.section];
    const priority = topicPriority({
      mastery,
      overdueCount: overdue,
      medianSeconds: entry.medianSeconds,
      targetSeconds: target,
      sectionBoost: sectionGap.has(t.section),
    });
    return {
      topicId: t.id,
      section: t.section,
      label: t.label,
      mastery,
      overdueCount: overdue,
      lastTested: entry.lastTested,
      medianSeconds: entry.medianSeconds,
      priority,
      reasonCodes: reasonCodesFor({
        mastery,
        overdueCount: overdue,
        medianSeconds: entry.medianSeconds,
        targetSeconds: target,
        sectionGap: sectionGap.has(t.section),
      }),
    };
  }).sort((a, b) => b.priority - a.priority || a.topicId.localeCompare(b.topicId));
}

export function freshCatHistory(d: Database.Database, userId: string) {
  const rows = d
    .prepare(
      "SELECT id, mode, freshness, started_at, score_snapshot_json, quality_flag FROM attempts WHERE user_id=? AND mode IN ('cat','diagnostic') AND score_snapshot_json IS NOT NULL ORDER BY started_at ASC",
    )
    .all(userId) as { id: string; mode: string; freshness: string; started_at: string; score_snapshot_json: string; quality_flag: string | null }[];
  return rows.map((r) => ({ ...r, score: JSON.parse(r.score_snapshot_json) }));
}

/** Kesiapan (PRD §1): median 3 CAT fresh independen terakhir; <3 = bukti belum cukup. */
export function readiness(d: Database.Database, userId: string) {
  // Brief v1.1: attempt berpenanda kualitas (memakai revisi cacat) dikeluarkan
  // dari metrik kesiapan bersih, tetapi tetap tercatat di riwayat.
  const fresh = freshCatHistory(d, userId).filter((r) => r.freshness === "fresh" && r.mode === "cat" && !r.quality_flag);
  const last3 = fresh.slice(-3);
  if (last3.length < 3) {
    return { status: "insufficient" as const, sample: fresh.length, medianTotal: null, label: "Data simulasi segar belum cukup (perlu 3 CAT independen)" };
  }
  const totals = last3.map((r) => r.score.total).sort((a, b) => a - b);
  const median = totals[1];
  const sectionsOk = last3.every((r) => r.score.bySection.TWK >= 65 && r.score.bySection.TIU >= 80 && r.score.bySection.TKP >= 166);
  return {
    status: "measured" as const,
    sample: fresh.length,
    medianTotal: median,
    targetMet: median >= 470 && sectionsOk,
    label: median >= 470 && sectionsOk ? "Median 3 CAT segar terakhir mencapai target latihan 470" : "Median 3 CAT segar terakhir belum mencapai target latihan 470",
  };
}
