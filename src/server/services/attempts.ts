import type Database from "better-sqlite3";
import { createHash } from "node:crypto";
import { newId } from "../auth/password";
import { loadQuestion, loadQuestionRevision, listApprovedIds } from "./questions";
import { PROFILE_GENERAL, type ThresholdKind } from "@/domain/exam/profile";
import { scoreItem } from "@/domain/exam/scoring";
import { seededShuffle, hashSeed } from "@/domain/learning/rng";
import { localDateString } from "@/domain/learning/dates";
import { initialReview, advanceReview } from "@/domain/review/schedule";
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
  section?: Section;
  count?: number;
  allowRepeatCat?: boolean;
  thresholdKind?: ThresholdKind;
  durationSeconds?: number; // custom practice saja; CAT standar selalu profil
}

export function createAttempt(d: Database.Database, userId: string, input: CreateAttemptInput): { attemptId: string; count: number; freshness: string; deadlineAt: string | null } {
  const now = new Date();
  const seed = hashSeed(`${userId}:${input.mode}:${now.toISOString()}:${Math.random()}`);
  const exposed = exposedFamilies(d, userId);
  let picked: { id: string; familyId: string }[] = [];
  let freshness = "fresh";
  let durationSeconds: number | null = null;
  let nonstandard = false;

  if (input.mode === "cat") {
    const active = d.prepare("SELECT id FROM attempts WHERE user_id=? AND mode='cat' AND status='active'").get(userId) as { id: string } | undefined;
    if (active) {
      const cnt = d.prepare("SELECT COUNT(*) as n FROM attempt_items WHERE attempt_id=?").get(active.id) as { n: number };
      const row = getAttemptRow(d, userId, active.id);
      return { attemptId: active.id, count: cnt.n, freshness: row.freshness, deadlineAt: row.deadline_at };
    }
    durationSeconds = PROFILE_GENERAL.durationSeconds;
    if (input.allowRepeatCat) {
      freshness = "repeat";
      const pool = listApprovedIds(d, {});
      picked = composeCat(pool, seed, exposed, true);
      if (picked.length < 110) throw new ServiceError("INSUFFICIENT_BANK", 422, "Bank soal tidak cukup untuk CAT 110 soal", { have: picked.length, need: 110 });
    } else {
      const pool = listApprovedIds(d, { split: "holdout" });
      const freshPool = pool.filter((p) => !exposed.has(p.familyId));
      const need = { TWK: 30, TIU: 35, TKP: 45 } as Record<Section, number>;
      const deficit: Record<string, number> = {};
      (Object.keys(need) as Section[]).forEach((s) => {
        const have = freshPool.filter((p) => p.section === s).length;
        if (have < need[s]) deficit[s] = need[s] - have;
      });
      if (Object.keys(deficit).length) {
        throw new ServiceError("INSUFFICIENT_FRESH_BANK", 422, "Bank soal segar (holdout) belum cukup untuk CAT standar. Lihat kekurangan per seksi.", { deficit, need });
      }
      picked = composeCat(freshPool, seed, exposed, false);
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
    const today = localDateString();
    const due = d
      .prepare("SELECT question_id FROM review_queue WHERE user_id=? AND due_date<=? ORDER BY due_date ASC")
      .all(userId, today) as { question_id: string }[];
    const ids = new Set(due.map((r) => r.question_id));
    const pool = listApprovedIds(d, { split: "learning" }).filter((p) => ids.has(p.id));
    picked = seededShuffle(pool, seed).slice(0, input.count ?? 20);
    if (!picked.length) throw new ServiceError("EMPTY_REVIEW", 422, "Tidak ada soal yang jatuh tempo untuk diulang hari ini.");
  } else {
    // practice
    const pool = listApprovedIds(d, { split: "learning", topicId: input.topicId, section: input.section });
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
  })();
  return { attemptId, count: picked.length, freshness, deadlineAt };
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
