import type Database from "better-sqlite3";
import { createHash } from "node:crypto";
import { newId } from "../auth/password";
import { loadQuestion, loadQuestionRevision, listApprovedIds } from "./questions";
import { PROFILE_GENERAL, type ThresholdKind } from "@/domain/exam/profile";
import { scoreItem } from "@/domain/exam/scoring";
import { seededShuffle, hashSeed } from "@/domain/learning/rng";
import { localDateString } from "@/domain/learning/dates";
import { initialReview, advanceReview } from "@/domain/review/schedule";
import { freshCatAvailability, pickFreshPackageFamilies, CAT_NEED } from "./availability";
import type { Section } from "@/domain/exam/taxonomy";

export type AttemptMode = "diagnostic" | "cat" | "practice" | "review";

export class ServiceError extends Error {
  constructor(
    public code: string,
    public status: number,
    message: string,
    public details?: unknown,
  ) {
    super(message);
  }
}

interface AttemptRow {
  id: string;
  user_id: string;
  mode: AttemptMode;
  freshness: string;
  profile_snapshot_json: string;
  started_at: string;
  deadline_at: string | null;
  submitted_at: string | null;
  status: string;
  selection_seed: number;
  score_snapshot_json: string | null;
  quality_flag: string | null;
}

export function getAttemptRow(d: Database.Database, userId: string, attemptId: string): AttemptRow {
  const row = d.prepare("SELECT * FROM attempts WHERE id=? AND user_id=?").get(attemptId, userId) as AttemptRow | undefined;
  if (!row) throw new ServiceError("NOT_FOUND", 404, "Attempt tidak ditemukan");
  return row;
}

function exposedFamilies(d: Database.Database, userId: string): Set<string> {
  const rows = d.prepare("SELECT family_id FROM exposures WHERE user_id=?").all(userId) as { family_id: string }[];
  return new Set(rows.map((r) => r.family_id));
}

function recordExposure(d: Database.Database, userId: string, familyId: string, attemptId: string, answered: boolean): void {
  const now = new Date().toISOString();
  d.prepare(
    `INSERT INTO exposures(user_id, family_id, first_revealed_at, first_answered_at, first_attempt_id)
     VALUES (?,?,?,?,?)
     ON CONFLICT(user_id, family_id) DO UPDATE SET first_answered_at = COALESCE(first_answered_at, excluded.first_answered_at)`,
  ).run(userId, familyId, now, answered ? now : null, attemptId);
}

export interface CreateAttemptInput {
  mode: AttemptMode;
  topicId?: string;
  topicIds?: string[];
  section?: Section;
  count?: number;
  allowRepeatCat?: boolean;
  thresholdKind?: ThresholdKind;
  durationSeconds?: number; // custom practice saja; CAT standar selalu profil
  /** Brief v1.1 F3: mulai sesi dari tugas rencana milik akun ini. */
  planTaskId?: string;
}

interface PlanTaskRow {
  id: string;
  kind: string;
  topic_ids_json: string;
  target_count: number | null;
  status: string;
  attempt_id: string | null;
}

const STARTABLE_TASK_KINDS: Record<string, AttemptMode> = {
  drill: "practice",
  recall: "practice",
  review: "review",
  cat: "cat",
  diagnostic: "diagnostic",
};

export function createAttempt(d: Database.Database, userId: string, input: CreateAttemptInput): { attemptId: string; count: number; freshness: string; deadlineAt: string | null; reused?: boolean } {
  const now = new Date();
  const seed = hashSeed(`${userId}:${input.mode}:${now.toISOString()}:${Math.random()}`);
  const exposed = exposedFamilies(d, userId);
  let picked: { id: string; familyId: string }[] = [];
  let freshness = "fresh";
  let durationSeconds: number | null = null;
  let nonstandard = false;

  // Brief v1.1 F3: ikatan tugas -> attempt. Server membaca topik & target dari
  // tugas milik akun ini sendiri; klik ulang membuka attempt yang sama.
  let planTask: PlanTaskRow | null = null;
  if (input.planTaskId) {
    planTask = (d.prepare("SELECT * FROM plan_tasks WHERE id=? AND user_id=?").get(input.planTaskId, userId) as PlanTaskRow | undefined) ?? null;
    if (!planTask) throw new ServiceError("NOT_FOUND", 404, "Tugas rencana tidak ditemukan");
    if (planTask.attempt_id) {
      const att = getAttemptRow(d, userId, planTask.attempt_id);
      const cnt = d.prepare("SELECT COUNT(*) as n FROM attempt_items WHERE attempt_id=?").get(att.id) as { n: number };
      return { attemptId: att.id, count: cnt.n, freshness: att.freshness, deadlineAt: att.deadline_at, reused: true };
    }
    const derivedMode = STARTABLE_TASK_KINDS[planTask.kind];
    if (!derivedMode) throw new ServiceError("VALIDATION", 422, "Tugas ini tidak memulai sesi soal.");
    input = {
      ...input,
      mode: derivedMode,
      topicIds: JSON.parse(planTask.topic_ids_json) as string[],
      topicId: undefined,
      count: planTask.target_count ?? undefined,
    };
  }

  if (input.mode === "cat" || input.mode === "diagnostic") {
    // Sesi ujian aktif: yang lewat tenggat difinalisasi dulu, yang masih
    // berjalan dikembalikan apa adanya (tidak pernah menumpuk dua sesi aktif).
    const active = d
      .prepare("SELECT id FROM attempts WHERE user_id=? AND mode=? AND status='active'")
      .get(userId, input.mode) as { id: string } | undefined;
    if (active) {
      const row = getAttemptRow(d, userId, active.id);
      if (row.deadline_at && new Date(row.deadline_at).getTime() <= Date.now()) {
        finalizeAttempt(d, userId, active.id);
        d.prepare("UPDATE attempts SET status='expired' WHERE id=? AND status='submitted'").run(active.id);
      } else {
        const cnt = d.prepare("SELECT COUNT(*) as n FROM attempt_items WHERE attempt_id=?").get(active.id) as { n: number };
        if (planTask) linkPlanTask(d, planTask.id, active.id);
        return { attemptId: active.id, count: cnt.n, freshness: row.freshness, deadlineAt: row.deadline_at, reused: true };
      }
    }
  }

  if (input.mode === "cat") {
    durationSeconds = PROFILE_GENERAL.durationSeconds;
    if (input.allowRepeatCat) {
      freshness = "repeat";
      const pool = listApprovedIds(d, {});
      picked = composeCat(pool, seed, exposed, true);
      if (picked.length < 110) throw new ServiceError("INSUFFICIENT_BANK", 422, "Bank soal tidak cukup untuk CAT 110 soal", { have: picked.length, need: 110 });
    } else {
      // Ketersediaan dari service yang sama dengan lobi CAT & planner (F3).
      const avail = freshCatAvailability(d, userId);
      if (!avail.canStart) {
        throw new ServiceError("INSUFFICIENT_FRESH_BANK", 422, "Bank soal segar (holdout) belum cukup untuk CAT standar. Lihat kekurangan per seksi.", {
          deficit: avail.deficit,
          families: avail.families,
          need: CAT_NEED,
        });
      }
      const pool = listApprovedIds(d, { split: "holdout" });
      const pkg = pickFreshPackageFamilies(pool, exposed);
      if (!pkg) throw new ServiceError("INSUFFICIENT_FRESH_BANK", 422, "Bank soal segar (holdout) belum cukup untuk CAT standar.", { deficit: avail.deficit, need: CAT_NEED });
      const inPackage = pool.filter((p) => pkg.familyIds.has(p.familyId));
      picked = composeCat(inPackage, seed, exposed, false);
      if (picked.length < 110) throw new ServiceError("INSUFFICIENT_FRESH_BANK", 422, "Paket segar tidak lengkap untuk CAT standar.", { have: picked.length, need: 110 });
    }
  } else if (input.mode === "diagnostic") {
    durationSeconds = PROFILE_GENERAL.durationSeconds;
    const pool = listApprovedIds(d, { split: "learning" });
    picked = composeCat(pool, seed, exposed, true);
    if (picked.length < 110) {
      nonstandard = true;
      freshness = "nonstandard";
    }
  } else if (input.mode === "review") {
    // Brief v1.1 F3: seleksi yang sama persis dengan GET /reviews/due —
    // jatuh tempo terlama dulu; sesi mengambil N pertama dari urutan itu.
    const selection = dueReviewSelection(d, userId);
    if (!selection.total) throw new ServiceError("EMPTY_REVIEW", 422, "Tidak ada soal yang jatuh tempo untuk diulang hari ini.");
    const byId = new Map(listApprovedIds(d, {}).map((p) => [p.id, p]));
    picked = selection.questionIds
      .slice(0, input.count ?? 20)
      .map((id) => byId.get(id))
      .filter((p): p is NonNullable<typeof p> => !!p)
      .map((p) => ({ id: p.id, familyId: p.familyId }));
    if (!picked.length) throw new ServiceError("EMPTY_REVIEW", 422, "Tidak ada soal yang jatuh tempo untuk diulang hari ini.");
  } else {
    // practice
    const allPool = listApprovedIds(d, { split: "learning", topicId: input.topicId, section: input.section });
    const pool = input.topicIds?.length ? allPool.filter((p) => input.topicIds!.includes(p.topicId)) : allPool;
    if (!pool.length) throw new ServiceError("NO_QUESTIONS", 422, "Belum ada soal terverifikasi untuk pilihan ini.");
    const unseen = pool.filter((p) => !exposed.has(p.familyId));
    const seen = pool.filter((p) => exposed.has(p.familyId));
    const ordered = [...seededShuffle(unseen, seed), ...seededShuffle(seen, seed + 1)];
    // Hindari famili sama dalam satu sesi.
    const famSeen = new Set<string>();
    picked = ordered.filter((p) => (famSeen.has(p.familyId) ? false : (famSeen.add(p.familyId), true))).slice(0, Math.min(50, Math.max(1, input.count ?? 10)));
  }

  if (!picked.length) throw new ServiceError("NO_QUESTIONS", 422, "Tidak ada soal yang tersedia.");

  const attemptId = newId("att_");
  const deadlineAt = durationSeconds ? new Date(now.getTime() + durationSeconds * 1000).toISOString() : null;
  const profileSnapshot = {
    profileId: PROFILE_GENERAL.id,
    version: PROFILE_GENERAL.version,
    durationSeconds,
    thresholdKind: input.thresholdKind ?? "general",
    nonstandard,
    sections: PROFILE_GENERAL.sections,
  };
  d.transaction(() => {
    d.prepare(
      "INSERT INTO attempts(id, user_id, mode, freshness, profile_snapshot_json, started_at, deadline_at, status, selection_seed) VALUES (?,?,?,?,?,?,?, 'active', ?)",
    ).run(attemptId, userId, input.mode, freshness, JSON.stringify(profileSnapshot), now.toISOString(), deadlineAt, seed);
    picked.forEach((p, i) => {
      const q = loadQuestion(d, p.id);
      if (!q) throw new Error(`Soal hilang: ${p.id}`);
      const optionOrder = seededShuffle(q.options.map((o) => o.id), seed + i * 97);
      const scoring = { section: q.section, correctOptionId: q.correctOptionId, optionScores: q.optionScores, topicId: q.topicId };
      d.prepare(
        "INSERT INTO attempt_items(attempt_id, position, question_id, revision, option_order_json, scoring_snapshot_json, family_id) VALUES (?,?,?,?,?,?,?)",
      ).run(attemptId, i, q.id, q.revision, JSON.stringify(optionOrder), JSON.stringify(scoring), q.familyId);
      d.prepare(
        "INSERT INTO responses(attempt_id, position, updated_at) VALUES (?,?,?)",
      ).run(attemptId, i, now.toISOString());
      recordExposure(d, userId, q.familyId, attemptId, false);
    });
    if (planTask) {
      d.prepare("UPDATE plan_tasks SET attempt_id=?, status='in_progress' WHERE id=? AND attempt_id IS NULL").run(attemptId, planTask.id);
    }
  })();
  return { attemptId, count: picked.length, freshness, deadlineAt };
}

function linkPlanTask(d: Database.Database, taskId: string, attemptId: string): void {
  d.prepare("UPDATE plan_tasks SET attempt_id=?, status='in_progress' WHERE id=? AND attempt_id IS NULL").run(attemptId, taskId);
}

/**
 * Brief v1.1 F3: SATU seleksi antrean pengulangan untuk semua pintu masuk
 * (GET /reviews/due, pembuatan sesi review, hitungan jatuh tempo di stats).
 * Aturan: milik akun ini, due_date <= hari ini (Asia/Jakarta), soal approved
 * dan revisi aktifnya tidak cacat, famili holdout hanya bila sudah pernah
 * terekspos ke akun ini, dan soal tidak sedang berada di attempt aktif.
 * Urutan deterministik: due_date ASC, question_id ASC.
 */
export function dueReviewSelection(
  d: Database.Database,
  userId: string,
  today: string = localDateString(),
): { questionIds: string[]; total: number; overdue: number } {
  const rows = d
    .prepare(
      `SELECT rq.question_id, rq.due_date FROM review_queue rq
       JOIN questions q ON q.id = rq.question_id AND q.status='approved'
       JOIN question_families f ON f.id = q.family_id
       WHERE rq.user_id=? AND rq.due_date<=?
         AND NOT EXISTS (SELECT 1 FROM defective_revisions dr WHERE dr.question_id=q.id AND dr.revision=q.current_revision)
         AND NOT (f.split='holdout' AND NOT EXISTS (SELECT 1 FROM exposures e WHERE e.user_id=rq.user_id AND e.family_id=f.id))
         AND NOT EXISTS (
           SELECT 1 FROM attempt_items ai JOIN attempts a ON a.id=ai.attempt_id
           WHERE ai.question_id=rq.question_id AND a.user_id=rq.user_id AND a.status='active')
       ORDER BY rq.due_date ASC, rq.question_id ASC`,
    )
    .all(userId, today) as { question_id: string; due_date: string }[];
  return {
    questionIds: rows.map((r) => r.question_id),
    total: rows.length,
    overdue: rows.filter((r) => r.due_date < today).length,
  };
}

function composeCat(
  pool: ReturnType<typeof listApprovedIds>,
  seed: number,
  exposed: Set<string>,
  allowExposed: boolean,
): { id: string; familyId: string }[] {
  const need = { TWK: 30, TIU: 35, TKP: 45 } as Record<Section, number>;
  const out: { id: string; familyId: string }[] = [];
  const famUsed = new Set<string>();
  (Object.keys(need) as Section[]).forEach((s, si) => {
    const candidates = seededShuffle(pool.filter((p) => p.section === s), seed + si * 131);
    const fresh = candidates.filter((p) => !exposed.has(p.familyId));
    const rest = candidates.filter((p) => exposed.has(p.familyId));
    const ordered = allowExposed ? [...fresh, ...rest] : fresh;
    for (const c of ordered) {
      if (out.filter((o) => pool.find((p) => p.id === o.id)?.section === s).length >= need[s]) break;
      if (famUsed.has(c.familyId)) continue;
      famUsed.add(c.familyId);
      out.push({ id: c.id, familyId: c.familyId });
    }
  });
  // Urutan tampil: TWK dulu, lalu TIU, lalu TKP (seperti CAT resmi per seksi).
  const order = { TWK: 0, TIU: 1, TKP: 2 } as Record<Section, number>;
  return out.sort((a, b) => order[(pool.find((p) => p.id === a.id)?.section ?? "TWK") as Section] - order[(pool.find((p) => p.id === b.id)?.section ?? "TWK") as Section]);
}

export function attemptMeta(d: Database.Database, userId: string, attemptId: string) {
  const att = getAttemptRow(d, userId, attemptId);
  maybeExpire(d, att);
  const fresh = getAttemptRow(d, userId, attemptId);
  const items = d
    .prepare(
      `SELECT ai.position, ai.question_id, r.selected_option_id, r.flagged, r.checked, s.topic_id, s.section
       FROM attempt_items ai
       JOIN responses r ON r.attempt_id=ai.attempt_id AND r.position=ai.position
       JOIN question_revisions s ON s.question_id=ai.question_id AND s.revision=ai.revision
       WHERE ai.attempt_id=? ORDER BY ai.position`,
    )
    .all(attemptId) as { position: number; question_id: string; selected_option_id: string | null; flagged: number; checked: number; topic_id: string; section: string }[];
  return {
    id: fresh.id,
    mode: fresh.mode,
    freshness: fresh.freshness,
    status: fresh.status,
    startedAt: fresh.started_at,
    deadlineAt: fresh.deadline_at,
    serverNow: new Date().toISOString(),
    profile: JSON.parse(fresh.profile_snapshot_json),
    qualityFlag: fresh.quality_flag,
    navigator: items.map((i) => ({
      position: i.position,
      answered: !!i.selected_option_id,
      flagged: i.flagged === 1,
      checked: i.checked === 1,
      section: i.section,
      topicId: i.topic_id,
    })),
  };
}

export function getItem(d: Database.Database, userId: string, attemptId: string, position: number) {
  const att = getAttemptRow(d, userId, attemptId);
  maybeExpire(d, att);
  const fresh = getAttemptRow(d, userId, attemptId);
  const row = d
    .prepare("SELECT * FROM attempt_items WHERE attempt_id=? AND position=?")
    .get(attemptId, position) as { question_id: string; revision: number; option_order_json: string; scoring_snapshot_json: string } | undefined;
  if (!row) throw new ServiceError("NOT_FOUND", 404, "Soal tidak ditemukan pada attempt ini");
  // Brief v1.1 F2 (HSL-01): konten dibaca dari revisi yang tercatat pada item
  // attempt, bukan revisi aktif bank. Skor tetap dari snapshot server.
  const qHist = loadQuestionRevision(d, row.question_id, row.revision);
  const historyLimited = !qHist;
  const q = qHist ?? loadQuestion(d, row.question_id);
  if (!q) throw new ServiceError("NOT_FOUND", 404, "Soal tidak ditemukan");
  const resp = d.prepare("SELECT * FROM responses WHERE attempt_id=? AND position=?").get(attemptId, position) as {
    selected_option_id: string | null;
    flagged: number;
    confidence: number | null;
    hint_used: number;
    checked: number;
    response_revision: number;
    earned_points: number | null;
  };
  const order = JSON.parse(row.option_order_json) as ("a" | "b" | "c" | "d" | "e")[];
  const byId = new Map(q.options.map((o) => [o.id, o]));
  const base = {
    position,
    questionId: q.id,
    revision: row.revision,
    historyLimited,
    section: q.section,
    topicId: q.topicId,
    stem: q.stem,
    media: q.media,
    options: order.map((oid) => ({ id: oid, text: byId.get(oid)!.text })),
    selectedOptionId: resp.selected_option_id,
    flagged: resp.flagged === 1,
    confidence: resp.confidence,
    hintUsed: resp.hint_used === 1,
    checked: resp.checked === 1,
    responseRevision: resp.response_revision,
    status: fresh.status,
  };
  // Kunci & pembahasan HANYA bila: practice sudah dicek, atau attempt sudah final.
  const reveal = fresh.status !== "active" || (fresh.mode === "practice" || fresh.mode === "review") && resp.checked === 1;
  if (!reveal) return base;
  return {
    ...base,
    correctOptionId: q.correctOptionId,
    optionScores: q.optionScores,
    explanation: q.explanation,
    optionRationales: q.optionRationales,
    earnedPoints: resp.earned_points,
    sourceRefs: q.sourceRefs,
  };
}

export interface SaveInput {
  optionId?: string | null;
  flagged?: boolean;
  confidence?: number | null;
  expectedRevision: number;
  requestId: string;
}

/** Hash isi mutasi untuk mengikat requestId ke payload-nya (Brief v1.1 F2). */
function savePayloadHash(attemptId: string, position: number, input: SaveInput): string {
  return createHash("sha256")
    .update(
      JSON.stringify({
        a: attemptId,
        p: position,
        o: input.optionId === undefined ? "∅" : input.optionId,
        f: input.flagged === undefined ? "∅" : input.flagged,
        c: input.confidence === undefined ? "∅" : input.confidence,
      }),
    )
    .digest("hex");
}

export function saveResponse(
  d: Database.Database,
  userId: string,
  attemptId: string,
  position: number,
  input: SaveInput,
) {
  const att = getAttemptRow(d, userId, attemptId);
  const resp = d.prepare("SELECT * FROM responses WHERE attempt_id=? AND position=?").get(attemptId, position) as
    | { response_revision: number; checked: number; selected_option_id: string | null; flagged: number; confidence: number | null }
    | undefined;
  if (!resp) throw new ServiceError("NOT_FOUND", 404, "Posisi tidak ditemukan");
  const confirmed = () => ({
    revision: resp.response_revision,
    optionId: resp.selected_option_id,
    flagged: resp.flagged === 1,
    confidence: resp.confidence,
  });
  // Idempotensi terikat isi: requestId yang sama + isi yang sama mengembalikan
  // keadaan kanonik tanpa mutasi baru — termasuk setelah attempt berakhir.
  // requestId yang sama untuk posisi/isi berbeda ditolak 409.
  const seen = d
    .prepare("SELECT attempt_id, position, payload_hash FROM response_events WHERE user_id=? AND request_id=?")
    .get(userId, input.requestId) as { attempt_id: string; position: number; payload_hash: string | null } | undefined;
  if (seen) {
    if (seen.attempt_id !== attemptId || seen.position !== position) {
      throw new ServiceError("REQUEST_ID_REUSED", 409, "requestId sudah dipakai untuk posisi lain.", confirmed());
    }
    if (seen.payload_hash && seen.payload_hash !== savePayloadHash(attemptId, position, input)) {
      throw new ServiceError("REQUEST_ID_REUSED", 409, "requestId sudah dipakai dengan isi yang berbeda.", confirmed());
    }
    return { ...confirmed(), saved: true, duplicate: true };
  }
  if (att.status !== "active") throw new ServiceError("EXPIRED", 410, "Attempt sudah berakhir");
  if (att.deadline_at && new Date(att.deadline_at).getTime() <= Date.now()) {
    finalizeAttempt(d, userId, attemptId);
    throw new ServiceError("EXPIRED", 410, "Waktu habis. Jawaban setelah deadline tidak diterima.");
  }
  if (resp.checked === 1) throw new ServiceError("CONFLICT", 409, "Jawaban sudah dikunci oleh pengecekan latihan");
  if (input.expectedRevision !== resp.response_revision) {
    throw new ServiceError("CONFLICT", 409, "Versi jawaban berubah. Muat ulang posisi ini.", {
      currentRevision: resp.response_revision,
      savedOptionId: resp.selected_option_id,
      savedFlagged: resp.flagged === 1,
      savedConfidence: resp.confidence,
    });
  }
  // Semantik kolom: tidak dikirim = dipertahankan; null eksplisit = dikosongkan.
  const nextOption = input.optionId === undefined ? resp.selected_option_id : input.optionId;
  const nextFlagged = input.flagged === undefined ? resp.flagged === 1 : input.flagged;
  const nextConfidence = input.confidence === undefined ? resp.confidence : input.confidence;
  const newRev = resp.response_revision + 1;
  const nowIso = new Date().toISOString();
  d.transaction(() => {
    const upd = d
      .prepare(
        "UPDATE responses SET selected_option_id=?, flagged=?, confidence=?, response_revision=?, first_seen_at=COALESCE(first_seen_at,?), updated_at=? WHERE attempt_id=? AND position=? AND response_revision=?",
      )
      .run(nextOption, nextFlagged ? 1 : 0, nextConfidence, newRev, nowIso, nowIso, attemptId, position, input.expectedRevision);
    if (upd.changes === 0) {
      throw new ServiceError("CONFLICT", 409, "Versi jawaban berubah. Muat ulang posisi ini.", { currentRevision: resp.response_revision });
    }
    d.prepare("INSERT INTO response_events(id, user_id, attempt_id, position, request_id, event_type, payload_hash, created_at) VALUES (?,?,?,?,?, 'save', ?, ?)").run(
      newId("evt_"), userId, attemptId, position, input.requestId, savePayloadHash(attemptId, position, input), nowIso,
    );
  })();
  return { revision: newRev, saved: true, duplicate: false, optionId: nextOption, flagged: nextFlagged, confidence: nextConfidence };
}

export function markHint(d: Database.Database, userId: string, attemptId: string, position: number): void {
  const att = getAttemptRow(d, userId, attemptId);
  if (att.status !== "active") throw new ServiceError("EXPIRED", 410, "Attempt sudah berakhir");
  d.prepare("UPDATE responses SET hint_used=1 WHERE attempt_id=? AND position=?").run(attemptId, position);
}

export function checkPractice(d: Database.Database, userId: string, attemptId: string, position: number) {
  const att = getAttemptRow(d, userId, attemptId);
  if (att.mode === "cat" || att.mode === "diagnostic") throw new ServiceError("FORBIDDEN", 403, "Pengecekan per soal tidak tersedia pada CAT/diagnostik");
  if (att.status !== "active") throw new ServiceError("EXPIRED", 410, "Attempt sudah berakhir");
  const item = d.prepare("SELECT * FROM attempt_items WHERE attempt_id=? AND position=?").get(attemptId, position) as
    | { question_id: string; scoring_snapshot_json: string; family_id: string }
    | undefined;
  if (!item) throw new ServiceError("NOT_FOUND", 404, "Posisi tidak ditemukan");
  const resp = d.prepare("SELECT * FROM responses WHERE attempt_id=? AND position=?").get(attemptId, position) as {
    selected_option_id: string | null;
    checked: number;
    hint_used: number;
    confidence: number | null;
    earned_points: number | null;
  };
  const scoring = JSON.parse(item.scoring_snapshot_json) as { section: Section; correctOptionId: "a" | "b" | "c" | "d" | "e" | null; optionScores: Record<string, number> | null; topicId: string };
  if (resp.checked === 1) {
    return { earnedPoints: resp.earned_points, alreadyChecked: true };
  }
  const earned = scoreItem(scoring, resp.selected_option_id);
  const today = localDateString();
  d.transaction(() => {
    d.prepare("UPDATE responses SET checked=1, earned_points=? WHERE attempt_id=? AND position=?").run(earned, attemptId, position);
    recordExposure(d, userId, item.family_id, attemptId, true);
    scheduleAfterAnswer(d, userId, item.question_id, scoring, earned, resp.hint_used === 1, resp.confidence, today, att.mode === "review");
  })();
  return { earnedPoints: earned, alreadyChecked: false };
}

function scheduleAfterAnswer(
  d: Database.Database,
  userId: string,
  questionId: string,
  scoring: { section: Section },
  earned: number,
  hintUsed: boolean,
  confidence: number | null,
  today: string,
  wasScheduledReview: boolean,
): void {
  const outcome =
    scoring.section === "TKP"
      ? { tkpScore: earned, hintUsed, lowConfidence: confidence != null && confidence <= 2 }
      : { correct: earned === 5, hintUsed, lowConfidence: confidence != null && confidence <= 2 };
  const existing = d.prepare("SELECT step, due_date FROM review_queue WHERE user_id=? AND question_id=?").get(userId, questionId) as
    | { step: number; due_date: string }
    | undefined;
  if (!existing) {
    const init = initialReview(today, outcome);
    d.prepare("INSERT INTO review_queue(user_id, question_id, step, due_date, last_reviewed_at) VALUES (?,?,?,?,?)").run(
      userId, questionId, init.step, init.dueDate, new Date().toISOString(),
    );
  } else if (wasScheduledReview) {
    const next = advanceReview({ step: existing.step, dueDate: existing.due_date }, today, outcome, true);
    d.prepare("UPDATE review_queue SET step=?, due_date=?, last_reviewed_at=? WHERE user_id=? AND question_id=?").run(
      next.step, next.dueDate, new Date().toISOString(), userId, questionId,
    );
  }
}

export function finalizeAttempt(d: Database.Database, userId: string, attemptId: string) {
  const att = getAttemptRow(d, userId, attemptId);
  if (att.status === "submitted" && att.score_snapshot_json) {
    return { alreadySubmitted: true, result: JSON.parse(att.score_snapshot_json) };
  }
  const items = d
    .prepare("SELECT * FROM attempt_items WHERE attempt_id=? ORDER BY position")
    .all(attemptId) as { position: number; question_id: string; scoring_snapshot_json: string; family_id: string }[];
  const bySection: Record<Section, number> = { TWK: 0, TIU: 0, TKP: 0 };
  const byTopic = new Map<string, { earned: number; max: number; n: number }>();
  const today = localDateString();
  let answered = 0;
  d.transaction(() => {
    for (const item of items) {
      const resp = d.prepare("SELECT * FROM responses WHERE attempt_id=? AND position=?").get(attemptId, item.position) as {
        selected_option_id: string | null;
        checked: number;
        hint_used: number;
        confidence: number | null;
      };
      const scoring = JSON.parse(item.scoring_snapshot_json) as { section: Section; correctOptionId: string | null; optionScores: Record<string, number> | null; topicId: string };
      const earned = scoreItem(scoring, resp.selected_option_id);
      if (resp.selected_option_id) answered++;
      bySection[scoring.section] += earned;
      const t = byTopic.get(scoring.topicId) ?? { earned: 0, max: 0, n: 0 };
      t.earned += earned;
      t.max += 5;
      t.n += 1;
      byTopic.set(scoring.topicId, t);
      d.prepare("UPDATE responses SET earned_points=? WHERE attempt_id=? AND position=?").run(earned, attemptId, item.position);
      recordExposure(d, userId, item.family_id, attemptId, !!resp.selected_option_id);
      if (att.mode === "cat" || att.mode === "diagnostic") {
        scheduleAfterAnswer(d, userId, item.question_id, scoring, earned, resp.hint_used === 1, resp.confidence, today, false);
      }
    }
    const snapshot = {
      bySection,
      total: bySection.TWK + bySection.TIU + bySection.TKP,
      answered,
      blank: items.length - answered,
      byTopic: Object.fromEntries(byTopic),
      finalizedAt: new Date().toISOString(),
    };
    d.prepare("UPDATE attempts SET status='submitted', submitted_at=?, score_snapshot_json=? WHERE id=?").run(
      new Date().toISOString(), JSON.stringify(snapshot), attemptId,
    );
    return snapshot;
  })();
  // Brief v1.1 F3: penyelesaian tugas rencana yang terikat ke attempt ini —
  // tepat satu kali. Sesi dengan >=1 jawaban terkonfirmasi menandai tugas
  // selesai; sesi tanpa jawaban mengembalikan tugas ke pending agar bisa
  // diulang (sesi kosongnya tetap tercatat di riwayat attempt).
  const linkedTask = d
    .prepare("SELECT id, status FROM plan_tasks WHERE attempt_id=? AND user_id=?")
    .get(attemptId, userId) as { id: string; status: string } | undefined;
  if (linkedTask && linkedTask.status !== "done") {
    if (answered >= 1) {
      d.prepare("UPDATE plan_tasks SET status='done', completed_at=? WHERE id=? AND status<>'done'").run(new Date().toISOString(), linkedTask.id);
    } else {
      d.prepare("UPDATE plan_tasks SET attempt_id=NULL, status='pending' WHERE id=?").run(linkedTask.id);
    }
  }
  const row = getAttemptRow(d, userId, attemptId);
  return { alreadySubmitted: false, result: JSON.parse(row.score_snapshot_json!) };
}

export function maybeExpire(d: Database.Database, att: AttemptRow): void {
  if (att.status === "active" && att.deadline_at && new Date(att.deadline_at).getTime() <= Date.now()) {
    finalizeAttempt(d, att.user_id, att.id);
    d.prepare("UPDATE attempts SET status='expired' WHERE id=? AND status='submitted'").run(att.id);
    // Pertahankan skor; status akhir tetap dapat dibaca lewat score_snapshot. Tandai expired lewat quality bila perlu.
  }
}
