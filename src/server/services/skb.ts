import type Database from "better-sqlite3";
import { createHash } from "node:crypto";
import { newId } from "../auth/password";
import { ServiceError } from "./attempts";
import { seededShuffle, hashSeed } from "@/domain/learning/rng";

// Service SKB (Brief Upgrade SKB F1). Domain terpisah dari SKD: tabel skb_*,
// namespace API /api/v1/skb. Pola simpan meniru save-contract SKD F2 v1.1
// (requestId terikat hash isi, expectedRevision, konflik 409 kanonik).
// Skor: benar 5, salah/kosong 0. DTO sesi aktif TIDAK memuat kunci/pembahasan.

export type SkbMode = "practice" | "timed_practice" | "simulation";
type Split = "learning" | "simulation";

interface TrackRevisionRow {
  id: string;
  track_id: string;
  version: number;
  status: string;
  verification_status: string;
  question_count: number | null;
  duration_seconds: number | null;
  dominant_calc: number;
  profile_label: string;
}

interface SkbAttemptRow {
  id: string;
  user_id: string;
  target_id: string | null;
  track_revision_id: string;
  mode: SkbMode;
  status: string;
  rules_snapshot_json: string;
  started_at: string;
  deadline_at: string | null;
  submitted_at: string | null;
  score_snapshot_json: string | null;
  quality_flag: string | null;
  repeat_package: number;
}

export function getPublishedRevision(d: Database.Database, revisionId: string): TrackRevisionRow {
  const row = d
    .prepare("SELECT * FROM skb_track_revisions WHERE id=? AND status='published'")
    .get(revisionId) as TrackRevisionRow | undefined;
  if (!row) throw new ServiceError("NOT_FOUND", 404, "Profil SKB tidak ditemukan atau belum terbit");
  return row;
}

export function listPublishedTracks(d: Database.Database) {
  const rows = d
    .prepare(
      `SELECT r.*, t.code, t.title FROM skb_track_revisions r JOIN skb_tracks t ON t.id=r.track_id
       WHERE r.status='published' ORDER BY t.code, r.version`,
    )
    .all() as (TrackRevisionRow & { code: string; title: string })[];
  return rows.map((r) => ({
    trackRevisionId: r.id,
    trackId: r.track_id,
    code: r.code,
    title: r.title,
    version: r.version,
    verificationStatus: r.verification_status,
    questionCount: r.question_count,
    durationSeconds: r.duration_seconds,
    dominantCalc: r.dominant_calc === 1,
    profileLabel: r.profile_label,
  }));
}

// ---------- Target ----------

export interface SkbTargetInput {
  trackRevisionId?: string;
  procurementYear?: number;
  agency?: string;
  positionName?: string;
  level?: string;
  differentiator?: string;
  announcementUrl?: string;
}

function targetDto(d: Database.Database, row: Record<string, unknown>) {
  let track: { title: string; profileLabel: string } | null = null;
  if (row.track_revision_id) {
    const t = d
      .prepare("SELECT t.title, r.profile_label FROM skb_track_revisions r JOIN skb_tracks t ON t.id=r.track_id WHERE r.id=?")
      .get(row.track_revision_id as string) as { title: string; profile_label: string } | undefined;
    track = t ? { title: t.title, profileLabel: t.profile_label } : null;
  }
  return {
    id: row.id as string,
    trackRevisionId: (row.track_revision_id as string | null) ?? null,
    trackTitle: track?.title ?? null,
    profileLabel: track?.profileLabel ?? null,
    procurementYear: (row.procurement_year as number | null) ?? null,
    agency: (row.agency as string | null) ?? null,
    positionName: (row.position_name as string | null) ?? null,
    level: (row.level as string | null) ?? null,
    differentiator: (row.differentiator as string | null) ?? null,
    announcementUrl: (row.announcement_url as string | null) ?? null,
    verificationStatus: row.verification_status as string,
    isCurrent: row.is_current === 1,
    createdAt: row.created_at as string,
  };
}

export function getCurrentTarget(d: Database.Database, userId: string) {
  const row = d
    .prepare("SELECT * FROM skb_targets WHERE user_id=? AND is_current=1 ORDER BY created_at DESC LIMIT 1")
    .get(userId) as Record<string, unknown> | undefined;
  return row ? targetDto(d, row) : null;
}

export function listTargets(d: Database.Database, userId: string) {
  const rows = d.prepare("SELECT * FROM skb_targets WHERE user_id=? ORDER BY created_at DESC").all(userId) as Record<string, unknown>[];
  return rows.map((r) => targetDto(d, r));
}

export function setTarget(d: Database.Database, userId: string, input: SkbTargetInput) {
  // Status verifikasi TIDAK PERNAH dari client: target tertaut mewarisi status
  // versi track terbit; target manual selalu 'unverified' (Brief SKB-01).
  let verification = "unverified";
  if (input.trackRevisionId) {
    const rev = getPublishedRevision(d, input.trackRevisionId);
    verification = rev.verification_status;
  }
  const id = newId("skt_");
  const now = new Date().toISOString();
  d.transaction(() => {
    d.prepare("UPDATE skb_targets SET is_current=0 WHERE user_id=?").run(userId);
    d.prepare(
      `INSERT INTO skb_targets(id, user_id, track_revision_id, procurement_year, agency, position_name, level, differentiator, announcement_url, verification_status, is_current, created_at, updated_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,1,?,?)`,
    ).run(
      id, userId, input.trackRevisionId ?? null, input.procurementYear ?? null, input.agency ?? null,
      input.positionName ?? null, input.level ?? null, input.differentiator ?? null, input.announcementUrl ?? null,
      verification, now, now,
    );
  })();
  const row = d.prepare("SELECT * FROM skb_targets WHERE id=?").get(id) as Record<string, unknown>;
  return targetDto(d, row);
}

// ---------- Topik & pelajaran ----------

interface EligibleRow { questionId: string; familyId: string; topicId: string; revision: number }

function eligibleQuestions(d: Database.Database, revisionId: string, split: Split, topicId?: string): EligibleRow[] {
  const rows = d
    .prepare(
      `SELECT q.id AS questionId, q.family_id AS familyId, q.topic_id AS topicId, q.current_revision AS revision
       FROM skb_questions q JOIN skb_question_families f ON f.id=q.family_id
       WHERE q.track_revision_id=? AND q.status='approved' AND f.split=? AND f.track_revision_id=?
       ${topicId ? "AND q.topic_id=?" : ""} ORDER BY q.family_id, q.id`,
    )
    .all(...(topicId ? [revisionId, split, revisionId, topicId] : [revisionId, split, revisionId])) as EligibleRow[];
  // Maksimal satu item per famili: daftar sudah terurut per famili.
  const seen = new Set<string>();
  return rows.filter((r) => (seen.has(r.familyId) ? false : (seen.add(r.familyId), true)));
}

export function countEligible(d: Database.Database, revisionId: string, split: Split, topicId?: string): number {
  return eligibleQuestions(d, revisionId, split, topicId).length;
}

export function listTrackTopics(d: Database.Database, revisionId: string) {
  const rev = getPublishedRevision(d, revisionId);
  const topics = d
    .prepare("SELECT * FROM skb_topics WHERE track_revision_id=? ORDER BY sort_order, label")
    .all(revisionId) as { id: string; slug: string; label: string; coverage_label: string; competency: string }[];
  return {
    trackRevisionId: rev.id,
    verificationStatus: rev.verification_status,
    questionCount: rev.question_count,
    durationSeconds: rev.duration_seconds,
    profileLabel: rev.profile_label,
    topics: topics.map((t) => {
      const lesson = d.prepare("SELECT slug FROM skb_lessons WHERE topic_id=? AND status='published'").get(t.id) as { slug: string } | undefined;
      return {
        topicId: t.id,
        slug: t.slug,
        label: t.label,
        coverageLabel: t.coverage_label,
        competency: t.competency,
        lessonSlug: lesson?.slug ?? null,
        learningFamilies: countEligible(d, revisionId, "learning", t.id),
        simulationFamilies: countEligible(d, revisionId, "simulation", t.id),
      };
    }),
  };
}

export function getLessonBySlug(d: Database.Database, slug: string, preferredRevisionId?: string) {
  const rows = d
    .prepare(
      `SELECT l.*, t.label AS topic_label, t.coverage_label, t.id AS topic_id
       FROM skb_lessons l JOIN skb_topics t ON t.id=l.topic_id
       JOIN skb_track_revisions r ON r.id=l.track_revision_id AND r.status='published'
       WHERE l.slug=? AND l.status='published' ORDER BY l.track_revision_id`,
    )
    .all(slug) as Record<string, unknown>[];
  if (!rows.length) throw new ServiceError("NOT_FOUND", 404, "Materi belum tersedia untuk topik ini");
  const row = rows.find((r) => r.track_revision_id === preferredRevisionId) ?? rows[0];
  const rev = d
    .prepare("SELECT * FROM skb_lesson_revisions WHERE lesson_id=? AND revision=?")
    .get(row.id as string, row.current_revision as number) as Record<string, unknown> | undefined;
  if (!rev) throw new ServiceError("NOT_FOUND", 404, "Revisi materi tidak ditemukan");
  return {
    slug,
    title: row.title as string,
    trackRevisionId: row.track_revision_id as string,
    topicId: row.topic_id as string,
    topicLabel: row.topic_label as string,
    coverageLabel: row.coverage_label as string,
    revision: row.current_revision as number,
    goal: rev.goal as string,
    competency: rev.competency as string,
    explanation: rev.explanation as string,
    example: rev.example as string,
    mistakes: rev.mistakes as string,
    summary: rev.summary as string,
    sourceRefs: JSON.parse(rev.source_refs_json as string),
    learningFamilies: countEligible(d, row.track_revision_id as string, "learning", row.topic_id as string),
  };
}

// ---------- Attempt ----------

export interface CreateSkbAttemptInput {
  mode: SkbMode;
  trackRevisionId: string;
  topicId?: string;
  count?: number;
  requestId?: string;
}

function createPayloadHash(input: CreateSkbAttemptInput): string {
  return createHash("sha256")
    .update(JSON.stringify({ m: input.mode, t: input.trackRevisionId, topic: input.topicId ?? null, c: input.count ?? null }))
    .digest("hex");
}

function exposedFamilies(d: Database.Database, userId: string): Set<string> {
  const rows = d.prepare("SELECT family_id FROM skb_exposures WHERE user_id=?").all(userId) as { family_id: string }[];
  return new Set(rows.map((r) => r.family_id));
}

function loadRevisionContent(d: Database.Database, questionId: string, revision: number) {
  const rev = d
    .prepare("SELECT * FROM skb_question_revisions WHERE question_id=? AND revision=?")
    .get(questionId, revision) as Record<string, unknown> | undefined;
  if (!rev) return null;
  const opts = d
    .prepare("SELECT option_id, text FROM skb_question_options WHERE question_id=? AND revision=? ORDER BY option_id")
    .all(questionId, revision) as { option_id: string; text: string }[];
  return {
    stem: rev.stem as string,
    explanation: rev.explanation as string,
    answerOptionId: rev.answer_option_id as string,
    optionOrder: rev.option_order as string,
    rationales: JSON.parse(rev.rationales_json as string) as Record<string, string>,
    sourceRefs: JSON.parse(rev.source_refs_json as string),
    options: opts.map((o) => ({ id: o.option_id, text: o.text })),
  };
}

export function createSkbAttempt(d: Database.Database, userId: string, input: CreateSkbAttemptInput) {
  const rev = getPublishedRevision(d, input.trackRevisionId);
  const now = new Date();
  const seed = hashSeed(`${userId}:skb:${input.mode}:${now.toISOString()}:${Math.random()}`);

  if (input.requestId) {
    const existing = d
      .prepare("SELECT * FROM skb_attempts WHERE user_id=? AND create_request_id=?")
      .get(userId, input.requestId) as SkbAttemptRow | undefined;
    if (existing) {
      const storedHash = d
        .prepare("SELECT create_payload_hash FROM skb_attempts WHERE id=?")
        .get(existing.id) as { create_payload_hash: string | null };
      if (storedHash.create_payload_hash && storedHash.create_payload_hash !== createPayloadHash(input)) {
        throw new ServiceError("REQUEST_ID_REUSED", 409, "requestId sudah dipakai dengan isi yang berbeda.");
      }
      const cnt = d.prepare("SELECT COUNT(*) AS n FROM skb_attempt_items WHERE attempt_id=?").get(existing.id) as { n: number };
      return { attemptId: existing.id, count: cnt.n, deadlineAt: existing.deadline_at, mode: existing.mode, reused: true, repeatPackage: existing.repeat_package === 1 };
    }
  }

  const exposed = exposedFamilies(d, userId);
  let picked: EligibleRow[] = [];
  let durationSeconds: number | null = null;
  let repeatPackage = false;
  let modeLabel = "";

  if (input.mode === "simulation") {
    if (rev.verification_status !== "verified" && rev.verification_status !== "verified_fixture") {
      throw new ServiceError("SIMULATION_UNAVAILABLE", 422, "Simulasi penuh belum tersedia: profil target belum terverifikasi.", {
        reason: "PROFILE_UNVERIFIED", verificationStatus: rev.verification_status,
      });
    }
    if (!rev.question_count) {
      throw new ServiceError("SIMULATION_UNAVAILABLE", 422, "Simulasi penuh belum tersedia: format CAT profil belum terklasifikasi.", { reason: "FORMAT_UNKNOWN" });
    }
    const pool = eligibleQuestions(d, rev.id, "simulation");
    if (pool.length < rev.question_count) {
      throw new ServiceError("SIMULATION_UNAVAILABLE", 422, "Simulasi penuh belum tersedia: cadangan simulasi belum cukup.", {
        reason: "INSUFFICIENT_BANK", needed: rev.question_count, available: pool.length,
      });
    }
    const unseen = seededShuffle(pool.filter((p) => !exposed.has(p.familyId)), seed);
    const seen = seededShuffle(pool.filter((p) => exposed.has(p.familyId)), seed + 1);
    picked = [...unseen, ...seen].slice(0, rev.question_count);
    repeatPackage = picked.some((p) => exposed.has(p.familyId));
    durationSeconds = rev.duration_seconds ?? 90 * 60;
    modeLabel = "Simulasi penuh";
  } else {
    if (!input.topicId) throw new ServiceError("VALIDATION", 422, "Latihan membutuhkan topicId.");
    const topic = d
      .prepare("SELECT id FROM skb_topics WHERE id=? AND track_revision_id=?")
      .get(input.topicId, rev.id) as { id: string } | undefined;
    if (!topic) throw new ServiceError("NOT_FOUND", 404, "Topik tidak termasuk profil ini");
    const pool = eligibleQuestions(d, rev.id, "learning", input.topicId);
    const requested = input.count ?? 10;
    if (requested > pool.length) {
      // Brief: respons stok aktual TANPA membuat sesi; UI menawarkan mulai
      // dengan jumlah aktual lewat request baru.
      throw new ServiceError("INSUFFICIENT_BANK", 422, "Stok soal latihan topik ini kurang dari yang diminta.", {
        requested, available: pool.length,
      });
    }
    const unseen = seededShuffle(pool.filter((p) => !exposed.has(p.familyId)), seed);
    const seen = seededShuffle(pool.filter((p) => exposed.has(p.familyId)), seed + 1);
    picked = [...unseen, ...seen].slice(0, requested);
    if (input.mode === "timed_practice") {
      durationSeconds = rev.duration_seconds ?? 90 * 60;
      modeLabel = "Latihan bertimer (bukan simulasi resmi)";
    } else {
      modeLabel = "Latihan";
    }
  }

  const attemptId = newId("ska_");
  const deadlineAt = durationSeconds ? new Date(now.getTime() + durationSeconds * 1000).toISOString() : null;
  const target = getCurrentTarget(d, userId);
  const rules = {
    mode: input.mode,
    modeLabel,
    questionCount: picked.length,
    durationSeconds,
    maxScore: picked.length * 5,
    pointsPerCorrect: 5,
    profileLabel: rev.profile_label,
    verificationStatus: rev.verification_status,
    trackRevisionId: rev.id,
    repeatPackage,
  };
  d.transaction(() => {
    d.prepare(
      `INSERT INTO skb_attempts(id, user_id, target_id, track_revision_id, mode, status, rules_snapshot_json, started_at, deadline_at, repeat_package, selection_seed, create_request_id, create_payload_hash)
       VALUES (?,?,?,?,?,'active',?,?,?,?,?,?,?)`,
    ).run(
      attemptId, userId, target && target.trackRevisionId === rev.id ? target.id : null, rev.id, input.mode,
      JSON.stringify(rules), now.toISOString(), deadlineAt, repeatPackage ? 1 : 0, seed,
      input.requestId ?? null, input.requestId ? createPayloadHash(input) : null,
    );
    picked.forEach((p, i) => {
      const content = loadRevisionContent(d, p.questionId, p.revision);
      if (!content) throw new Error(`Revisi soal hilang: ${p.questionId}@${p.revision}`);
      const order = content.optionOrder === "numeric"
        ? [...content.options].sort((a, b) => Number(a.text) - Number(b.text)).map((o) => o.id)
        : seededShuffle(content.options.map((o) => o.id), seed + i * 97);
      d.prepare(
        "INSERT INTO skb_attempt_items(attempt_id, position, question_id, revision, family_id, topic_id, option_order_json, answer_option_id) VALUES (?,?,?,?,?,?,?,?)",
      ).run(attemptId, i, p.questionId, p.revision, p.familyId, p.topicId, JSON.stringify(order), content.answerOptionId);
      d.prepare("INSERT INTO skb_responses(attempt_id, position, updated_at) VALUES (?,?,?)").run(attemptId, i, now.toISOString());
      d.prepare(
        "INSERT OR IGNORE INTO skb_exposures(user_id, family_id, first_attempt_id, exposed_at) VALUES (?,?,?,?)",
      ).run(userId, p.familyId, attemptId, now.toISOString());
    });
  })();
  return { attemptId, count: picked.length, deadlineAt, mode: input.mode, repeatPackage };
}

export function getSkbAttemptRow(d: Database.Database, userId: string, attemptId: string): SkbAttemptRow {
  const row = d.prepare("SELECT * FROM skb_attempts WHERE id=? AND user_id=?").get(attemptId, userId) as SkbAttemptRow | undefined;
  if (!row) throw new ServiceError("NOT_FOUND", 404, "Sesi SKB tidak ditemukan");
  return row;
}

export function skbAttemptMeta(d: Database.Database, userId: string, attemptId: string) {
  maybeExpireSkb(d, getSkbAttemptRow(d, userId, attemptId));
  const att = getSkbAttemptRow(d, userId, attemptId);
  const items = d
    .prepare(
      `SELECT ai.position, ai.topic_id, r.selected_option_id, r.flagged FROM skb_attempt_items ai
       JOIN skb_responses r ON r.attempt_id=ai.attempt_id AND r.position=ai.position
       WHERE ai.attempt_id=? ORDER BY ai.position`,
    )
    .all(attemptId) as { position: number; topic_id: string; selected_option_id: string | null; flagged: number }[];
  return {
    id: att.id,
    mode: att.mode,
    status: att.status,
    startedAt: att.started_at,
    deadlineAt: att.deadline_at,
    serverNow: new Date().toISOString(),
    rules: JSON.parse(att.rules_snapshot_json),
    repeatPackage: att.repeat_package === 1,
    qualityFlag: att.quality_flag,
    navigator: items.map((i) => ({ position: i.position, answered: !!i.selected_option_id, flagged: i.flagged === 1, topicId: i.topic_id })),
  };
}

export function getSkbItem(d: Database.Database, userId: string, attemptId: string, position: number) {
  maybeExpireSkb(d, getSkbAttemptRow(d, userId, attemptId));
  const att = getSkbAttemptRow(d, userId, attemptId);
  const row = d
    .prepare("SELECT * FROM skb_attempt_items WHERE attempt_id=? AND position=?")
    .get(attemptId, position) as { question_id: string; revision: number; option_order_json: string } | undefined;
  if (!row) throw new ServiceError("NOT_FOUND", 404, "Soal tidak ditemukan pada sesi ini");
  const content = loadRevisionContent(d, row.question_id, row.revision);
  if (!content) throw new ServiceError("NOT_FOUND", 404, "Revisi soal tidak ditemukan");
  const resp = d
    .prepare("SELECT * FROM skb_responses WHERE attempt_id=? AND position=?")
    .get(attemptId, position) as { selected_option_id: string | null; flagged: number; response_revision: number; earned_points: number | null };
  const order = JSON.parse(row.option_order_json) as string[];
  const byId = new Map(content.options.map((o) => [o.id, o]));
  const base = {
    position,
    questionId: row.question_id,
    revision: row.revision,
    stem: content.stem,
    options: order.map((oid) => ({ id: oid, text: byId.get(oid)!.text })),
    selectedOptionId: resp.selected_option_id,
    flagged: resp.flagged === 1,
    responseRevision: resp.response_revision,
    status: att.status,
  };
  if (att.status === "active") return base; // kunci & pembahasan tetap di server
  return {
    ...base,
    answerOptionId: content.answerOptionId,
    explanation: content.explanation,
    rationales: content.rationales,
    sourceRefs: content.sourceRefs,
    earnedPoints: resp.earned_points,
  };
}

export interface SkbSaveInput {
  optionId?: string | null;
  flagged?: boolean;
  expectedRevision: number;
  requestId: string;
}

function skbSaveHash(attemptId: string, position: number, input: SkbSaveInput): string {
  return createHash("sha256")
    .update(JSON.stringify({ a: attemptId, p: position, o: input.optionId === undefined ? "∅" : input.optionId, f: input.flagged === undefined ? "∅" : input.flagged }))
    .digest("hex");
}

export function saveSkbResponse(d: Database.Database, userId: string, attemptId: string, position: number, input: SkbSaveInput) {
  const att = getSkbAttemptRow(d, userId, attemptId);
  const resp = d
    .prepare("SELECT * FROM skb_responses WHERE attempt_id=? AND position=?")
    .get(attemptId, position) as { response_revision: number; selected_option_id: string | null; flagged: number } | undefined;
  if (!resp) throw new ServiceError("NOT_FOUND", 404, "Posisi tidak ditemukan");
  const item = d
    .prepare("SELECT answer_option_id FROM skb_attempt_items WHERE attempt_id=? AND position=?")
    .get(attemptId, position) as { answer_option_id: string } | undefined;
  if (!item) throw new ServiceError("NOT_FOUND", 404, "Posisi tidak ditemukan");
  if (input.optionId !== undefined && input.optionId !== null) {
    const valid = d
      .prepare("SELECT option_id FROM skb_question_options qo JOIN skb_attempt_items ai ON qo.question_id=ai.question_id AND qo.revision=ai.revision WHERE ai.attempt_id=? AND ai.position=? AND qo.option_id=?")
      .get(attemptId, position, input.optionId);
    if (!valid) throw new ServiceError("VALIDATION", 422, "Opsi bukan bagian dari soal ini.");
  }
  const confirmed = () => ({ revision: resp.response_revision, optionId: resp.selected_option_id, flagged: resp.flagged === 1 });
  const seen = d
    .prepare("SELECT attempt_id, position, payload_hash FROM skb_response_events WHERE user_id=? AND request_id=?")
    .get(userId, input.requestId) as { attempt_id: string; position: number; payload_hash: string | null } | undefined;
  if (seen) {
    if (seen.attempt_id !== attemptId || seen.position !== position || (seen.payload_hash && seen.payload_hash !== skbSaveHash(attemptId, position, input))) {
      throw new ServiceError("REQUEST_ID_REUSED", 409, "requestId sudah dipakai dengan isi/posisi berbeda.", confirmed());
    }
    return { ...confirmed(), saved: true, duplicate: true };
  }
  if (att.status !== "active") throw new ServiceError("EXPIRED", 410, "Sesi sudah berakhir");
  if (att.deadline_at && new Date(att.deadline_at).getTime() <= Date.now()) {
    finalizeSkbAttempt(d, userId, attemptId, true);
    throw new ServiceError("EXPIRED", 410, "Waktu habis. Jawaban setelah deadline tidak diterima.");
  }
  if (input.expectedRevision !== resp.response_revision) {
    throw new ServiceError("CONFLICT", 409, "Versi jawaban berubah. Muat ulang posisi ini.", {
      currentRevision: resp.response_revision,
      savedOptionId: resp.selected_option_id,
      savedFlagged: resp.flagged === 1,
    });
  }
  const nextOption = input.optionId === undefined ? resp.selected_option_id : input.optionId;
  const nextFlagged = input.flagged === undefined ? resp.flagged === 1 : input.flagged;
  const newRev = resp.response_revision + 1;
  const nowIso = new Date().toISOString();
  d.transaction(() => {
    const upd = d
      .prepare("UPDATE skb_responses SET selected_option_id=?, flagged=?, response_revision=?, updated_at=? WHERE attempt_id=? AND position=? AND response_revision=?")
      .run(nextOption, nextFlagged ? 1 : 0, newRev, nowIso, attemptId, position, input.expectedRevision);
    if (upd.changes === 0) throw new ServiceError("CONFLICT", 409, "Versi jawaban berubah. Muat ulang posisi ini.", { currentRevision: resp.response_revision });
    d.prepare("INSERT INTO skb_response_events(id, user_id, attempt_id, position, request_id, payload_hash, created_at) VALUES (?,?,?,?,?,?,?)").run(
      newId("ske_"), userId, attemptId, position, input.requestId, skbSaveHash(attemptId, position, input), nowIso,
    );
  })();
  return { revision: newRev, saved: true, duplicate: false, optionId: nextOption, flagged: nextFlagged };
}

export function finalizeSkbAttempt(d: Database.Database, userId: string, attemptId: string, viaDeadline = false) {
  const att = getSkbAttemptRow(d, userId, attemptId);
  if (att.status !== "active" && att.score_snapshot_json) {
    return { alreadySubmitted: true, result: JSON.parse(att.score_snapshot_json) };
  }
  const items = d
    .prepare("SELECT * FROM skb_attempt_items WHERE attempt_id=? ORDER BY position")
    .all(attemptId) as { position: number; answer_option_id: string; topic_id: string }[];
  let correct = 0;
  let answered = 0;
  const byTopic = new Map<string, { correct: number; total: number }>();
  d.transaction(() => {
    for (const item of items) {
      const resp = d
        .prepare("SELECT selected_option_id FROM skb_responses WHERE attempt_id=? AND position=?")
        .get(attemptId, item.position) as { selected_option_id: string | null };
      const earned = resp.selected_option_id && resp.selected_option_id === item.answer_option_id ? 5 : 0;
      if (resp.selected_option_id) answered++;
      if (earned === 5) correct++;
      const t = byTopic.get(item.topic_id) ?? { correct: 0, total: 0 };
      t.total += 1;
      if (earned === 5) t.correct += 1;
      byTopic.set(item.topic_id, t);
      d.prepare("UPDATE skb_responses SET earned_points=? WHERE attempt_id=? AND position=?").run(earned, attemptId, item.position);
    }
  })();
  const snapshot = {
    mode: att.mode,
    totalItems: items.length,
    correct,
    answered,
    blank: items.length - answered,
    points: correct * 5,
    maxPoints: items.length * 5,
    percent: items.length ? Math.round((correct / items.length) * 10000) / 100 : 0,
    byTopic: Object.fromEntries(byTopic),
    finalizedAt: new Date().toISOString(),
  };
  d.prepare("UPDATE skb_attempts SET status=?, submitted_at=?, score_snapshot_json=? WHERE id=?").run(
    viaDeadline ? "expired" : "submitted", snapshot.finalizedAt, JSON.stringify(snapshot), attemptId,
  );
  return { alreadySubmitted: false, result: snapshot };
}

function maybeExpireSkb(d: Database.Database, att: SkbAttemptRow): void {
  if (att.status === "active" && att.deadline_at && new Date(att.deadline_at).getTime() <= Date.now()) {
    finalizeSkbAttempt(d, att.user_id, att.id, true);
  }
}

export function getSkbResult(d: Database.Database, userId: string, attemptId: string) {
  maybeExpireSkb(d, getSkbAttemptRow(d, userId, attemptId));
  const att = getSkbAttemptRow(d, userId, attemptId);
  if (att.status === "active") throw new ServiceError("CONFLICT", 409, "Sesi belum difinalisasi");
  const result = JSON.parse(att.score_snapshot_json!) as Record<string, unknown>;
  const items = d
    .prepare("SELECT * FROM skb_attempt_items WHERE attempt_id=? ORDER BY position")
    .all(attemptId) as { position: number; question_id: string; revision: number; topic_id: string; option_order_json: string }[];
  const qualityNotes: { position: number; note: string }[] = [];
  const review = items.map((item) => {
    const q = d.prepare("SELECT status, current_revision FROM skb_questions WHERE id=?").get(item.question_id) as { status: string; current_revision: number };
    if (q.status === "quarantined") qualityNotes.push({ position: item.position, note: "Soal dikarantina setelah sesi ini dibuat; skor snapshot tidak berubah." });
    else if (q.current_revision !== item.revision) qualityNotes.push({ position: item.position, note: "Revisi baru terbit setelah sesi; telaah ini tetap memakai revisi asal sesi." });
    const dto = getSkbItem(d, userId, attemptId, item.position);
    return { ...dto, topicId: item.topic_id };
  });
  return { attemptId: att.id, mode: att.mode, status: att.status, rules: JSON.parse(att.rules_snapshot_json), result, items: review, qualityNotes };
}

export function listSkbAttempts(d: Database.Database, userId: string) {
  const rows = d
    .prepare("SELECT * FROM skb_attempts WHERE user_id=? ORDER BY started_at DESC LIMIT 50")
    .all(userId) as SkbAttemptRow[];
  return rows.map((r) => ({
    id: r.id,
    mode: r.mode,
    status: r.status,
    trackRevisionId: r.track_revision_id,
    startedAt: r.started_at,
    submittedAt: r.submitted_at,
    result: r.score_snapshot_json ? JSON.parse(r.score_snapshot_json) : null,
  }));
}

export function getSkbProgress(d: Database.Database, userId: string) {
  const currentTarget = getCurrentTarget(d, userId);
  const revisionIds = d
    .prepare("SELECT DISTINCT track_revision_id FROM skb_attempts WHERE user_id=?")
    .all(userId) as { track_revision_id: string }[];
  const ids = new Set(revisionIds.map((r) => r.track_revision_id));
  if (currentTarget?.trackRevisionId) ids.add(currentTarget.trackRevisionId);
  const tracks = [...ids].map((revId) => {
    const overview = listTrackTopics(d, revId);
    const attempts = d
      .prepare("SELECT * FROM skb_attempts WHERE user_id=? AND track_revision_id=? ORDER BY started_at DESC")
      .all(userId, revId) as SkbAttemptRow[];
    const finalized = attempts.filter((a) => a.status !== "active");
    const topics = overview.topics.map((t) => {
      const seen = d
        .prepare(
          `SELECT COUNT(DISTINCT e.family_id) AS n FROM skb_exposures e JOIN skb_question_families f ON f.id=e.family_id
           WHERE e.user_id=? AND f.track_revision_id=? AND EXISTS (SELECT 1 FROM skb_questions q WHERE q.family_id=f.id AND q.topic_id=?)`,
        )
        .get(userId, revId, t.topicId) as { n: number };
      let sampleItems = 0;
      let sampleCorrect = 0;
      let latestPercent: number | null = null;
      for (const a of finalized) {
        const snap = a.score_snapshot_json ? (JSON.parse(a.score_snapshot_json) as { byTopic: Record<string, { correct: number; total: number }>; percent: number }) : null;
        if (!snap) continue;
        const bt = snap.byTopic[t.topicId];
        if (bt) {
          sampleItems += bt.total;
          sampleCorrect += bt.correct;
        }
        if (latestPercent === null && snap.byTopic[t.topicId]) latestPercent = bt ? Math.round((bt.correct / bt.total) * 10000) / 100 : null;
      }
      return {
        ...t,
        familiesSeen: seen.n,
        sampleItems,
        sampleCorrect,
        latestPercent,
        measured: sampleItems > 0,
      };
    });
    return {
      trackRevisionId: revId,
      profileLabel: overview.profileLabel,
      verificationStatus: overview.verificationStatus,
      attempts: attempts.length,
      finalizedAttempts: finalized.length,
      topics,
    };
  });
  return { currentTarget, history: listTargets(d, userId), tracks };
}

// ---------- Transisi bank (dipakai F2/admin nanti; diuji di SKB-07) ----------

export interface SkbRevisionInput {
  stem: string;
  explanation: string;
  answerOptionId: string;
  optionOrder?: string;
  difficulty?: string;
  rationales: Record<string, string>;
  sourceRefs: { id: string; locator: string }[];
  options: { id: string; text: string }[];
}

/** Terbitkan revisi baru sebagai revisi aktif approved (pointer berubah
 * atomik). Sesi lama tetap membaca revisi yang tercatat pada itemnya. */
export function publishSkbRevision(d: Database.Database, questionId: string, input: SkbRevisionInput, reviewer: string, reason: string) {
  const q = d.prepare("SELECT current_revision FROM skb_questions WHERE id=?").get(questionId) as { current_revision: number } | undefined;
  if (!q) throw new ServiceError("NOT_FOUND", 404, "Soal tidak ditemukan");
  const next = q.current_revision + 1;
  const now = new Date().toISOString();
  const hash = createHash("sha256").update(JSON.stringify({ questionId, next, input })).digest("hex");
  d.transaction(() => {
    d.prepare(
      `INSERT INTO skb_question_revisions(question_id, revision, kind, stem, explanation, answer_option_id, option_order, difficulty, rationales_json, source_refs_json, content_hash)
       VALUES (?,?,'single_choice',?,?,?,?,?,?,?,?)`,
    ).run(questionId, next, input.stem, input.explanation, input.answerOptionId, input.optionOrder ?? "shuffle", input.difficulty ?? "medium", JSON.stringify(input.rationales), JSON.stringify(input.sourceRefs), hash);
    for (const opt of input.options) {
      d.prepare("INSERT INTO skb_question_options(question_id, revision, option_id, text) VALUES (?,?,?,?)").run(questionId, next, opt.id, opt.text);
    }
    d.prepare("UPDATE skb_questions SET current_revision=?, status='approved' WHERE id=?").run(next, questionId);
    d.prepare("INSERT INTO skb_reviews(id, question_id, revision, reviewer, method, verdict, reason, created_at) VALUES (?,?,?,?,?,'approved',?,?)").run(
      newId("skr_"), questionId, next, reviewer, "manual_publish", reason, now,
    );
  })();
  return { questionId, revision: next };
}

/** Karantina: revisi terdampak keluar dari sesi baru; sesi lama tidak berubah. */
export function quarantineSkbQuestion(d: Database.Database, questionId: string, reviewer: string, reason: string) {
  const q = d.prepare("SELECT current_revision FROM skb_questions WHERE id=?").get(questionId) as { current_revision: number } | undefined;
  if (!q) throw new ServiceError("NOT_FOUND", 404, "Soal tidak ditemukan");
  d.transaction(() => {
    d.prepare("UPDATE skb_questions SET status='quarantined' WHERE id=?").run(questionId);
    d.prepare("INSERT INTO skb_reviews(id, question_id, revision, reviewer, method, verdict, reason, created_at) VALUES (?,?,?,?,?,'quarantined',?,?)").run(
      newId("skr_"), questionId, q.current_revision, reviewer, "manual_quarantine", reason, new Date().toISOString(),
    );
  })();
  return { questionId, status: "quarantined" };
}
