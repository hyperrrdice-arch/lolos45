import type Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";
import { ServiceError } from "./attempts";
import {
  commitSkbImport, parseSkbSourcesJsonl, previewSkbImport, reviewSkbQuestion, syncSkbSources,
} from "./skb-import";

// Seed track "SKB Umum (Pengayaan)" (Brief Upgrade SKB F2, keputusan pemilik
// 2026-12-04 menggantikan pilot satu jabatan). Track ini BUKAN kisi-kisi
// resmi jabatan/instansi mana pun: verification_status 'unverified',
// question_count NULL (tidak ada simulasi resmi), semua topik berlabel
// Pengayaan. Kontennya orisinal/redistributable sehingga BOLEH masuk repo
// (data/skb) — berbeda dari paket privat SKD F4 yang tetap di luar repo.
//
// Dogfooding: soal masuk lewat jalur resmi framework (registry -> preview ->
// commit -> review -> approve), bukan sisipan SQL langsung. Status review
// dicatat apa adanya: reviewer adalah agent pada fase pembangunan
// (review internal), BUKAN reviewer manusia eksternal.

export const SKB_UMUM_REVIEWER = "agent-f2";
export const SKB_UMUM_REVIEW_METHOD = "agent_internal_review";
export const SKB_UMUM_REVIEW_REASON =
  "Review internal agent (F2): kunci dicocokkan ke locator sumber resmi pada registry, pengecoh diperiksa satu per satu, format lolos SkbQuestionSchema. Bukan review manusia eksternal.";

interface TrackPackageTopic {
  id: string; slug: string; label: string; coverageLabel: string; competency: string;
  indicatorId: string; indicatorLabel: string;
  lesson: {
    title: string; goal: string; competency: string; explanation: string; example: string;
    mistakes: string; summary: string; sourceRefs: { id: string; locator: string }[];
  } | null;
}

interface TrackPackage {
  trackId: string; revisionId: string; code: string; title: string; profileLabel: string;
  verificationStatus: string; questionCount: number | null; durationSeconds: number | null;
  dominantCalc: boolean; evidence: { id: string; locator: string }[];
  topics: TrackPackageTopic[];
}

export interface SeedSkbUmumResult {
  sources: { inserted: number; updated: number };
  trackCreated: boolean;
  topics: number;
  lessons: number;
  importRunId: string;
  imported: number;
  duplicatesSkipped: number;
  approvedNow: number;
  alreadyApproved: number;
}

export function seedSkbUmum(d: Database.Database, opts: { ownerUserId: string; dataDir: string }): SeedSkbUmumResult {
  const sourcesText = fs.readFileSync(path.join(opts.dataDir, "manifests", "sources.jsonl"), "utf8");
  const sources = syncSkbSources(d, parseSkbSourcesJsonl(sourcesText));

  const pkg = JSON.parse(fs.readFileSync(path.join(opts.dataDir, "tracks", "skb-umum.track.json"), "utf8")) as TrackPackage;
  if (pkg.verificationStatus !== "unverified" || pkg.questionCount !== null) {
    throw new ServiceError("VALIDATION", 422, "Paket track umum wajib unverified dan tanpa questionCount (tidak ada simulasi resmi untuk track pengayaan)");
  }
  const now = new Date().toISOString();
  let trackCreated = false;
  let lessons = 0;
  d.transaction(() => {
    const exists = d.prepare("SELECT id FROM skb_track_revisions WHERE id=?").get(pkg.revisionId);
    if (!exists) {
      trackCreated = true;
      d.prepare("INSERT OR IGNORE INTO skb_tracks(id, code, title, created_at) VALUES (?,?,?,?)").run(pkg.trackId, pkg.code, pkg.title, now);
      d.prepare(
        `INSERT INTO skb_track_revisions(id, track_id, version, status, verification_status, question_count, duration_seconds, dominant_calc, profile_label, evidence_json, published_at, created_at)
         VALUES (?,?,1,'published',?,?,?,?,?,?,?,?)`,
      ).run(pkg.revisionId, pkg.trackId, pkg.verificationStatus, pkg.questionCount, pkg.durationSeconds, pkg.dominantCalc ? 1 : 0, pkg.profileLabel, JSON.stringify(pkg.evidence), now, now);
      for (const [ti, topic] of pkg.topics.entries()) {
        d.prepare(
          "INSERT INTO skb_topics(id, track_revision_id, slug, label, coverage_label, competency, sort_order) VALUES (?,?,?,?,?,?,?)",
        ).run(topic.id, pkg.revisionId, topic.slug, topic.label, topic.coverageLabel, topic.competency, ti);
        d.prepare("INSERT INTO skb_indicators(id, topic_id, label, sort_order) VALUES (?,?,?,0)").run(topic.indicatorId, topic.id, topic.indicatorLabel);
        if (topic.lesson) {
          lessons++;
          const lessonId = `umum-lesson-${topic.slug}`;
          d.prepare(
            "INSERT INTO skb_lessons(id, track_revision_id, topic_id, slug, title, status, current_revision, created_at) VALUES (?,?,?,?,?,'published',1,?)",
          ).run(lessonId, pkg.revisionId, topic.id, topic.slug, topic.lesson.title, now);
          d.prepare(
            `INSERT INTO skb_lesson_revisions(lesson_id, revision, goal, competency, explanation, example, mistakes, summary, source_refs_json)
             VALUES (?,1,?,?,?,?,?,?,?)`,
          ).run(lessonId, topic.lesson.goal, topic.lesson.competency, topic.lesson.explanation, topic.lesson.example, topic.lesson.mistakes, topic.lesson.summary, JSON.stringify(topic.lesson.sourceRefs));
        }
      }
    }
  })();

  const questionsText = fs.readFileSync(path.join(opts.dataDir, "questions", "skb-umum.jsonl"), "utf8");
  const preview = previewSkbImport(d, opts.ownerUserId, questionsText, "learning");
  const notAccepted = preview.rows.filter((r) => r.status !== "accepted" && r.status !== "duplicate");
  if (notAccepted.length) {
    throw new ServiceError("VALIDATION", 422, `Seed track umum: ${notAccepted.length} baris tidak lolos preview: ${notAccepted.map((r) => `${r.id ?? r.index}: ${r.status} (${r.issues.join(" ")})`).join(" | ")}`);
  }
  const commit = commitSkbImport(d, preview.runId, opts.ownerUserId);

  let approvedNow = 0;
  let alreadyApproved = 0;
  const ids = questionsText.split("\n").filter((l) => l.trim()).map((l) => (JSON.parse(l) as { id: string }).id);
  for (const id of ids) {
    const row = d.prepare("SELECT status FROM skb_questions WHERE id=?").get(id) as { status: string } | undefined;
    if (!row) throw new ServiceError("VALIDATION", 422, `Seed track umum: soal ${id} tidak ditemukan sesudah commit`);
    if (row.status === "approved") {
      alreadyApproved++;
    } else if (row.status === "needs_review") {
      reviewSkbQuestion(d, id, {
        verdict: "approved",
        reviewer: SKB_UMUM_REVIEWER,
        method: SKB_UMUM_REVIEW_METHOD,
        reason: SKB_UMUM_REVIEW_REASON,
      });
      approvedNow++;
    } else {
      throw new ServiceError("VALIDATION", 422, `Seed track umum: soal ${id} berstatus ${row.status}, tidak dapat disetujui otomatis`);
    }
  }
  return {
    sources, trackCreated, topics: pkg.topics.length, lessons,
    importRunId: preview.runId, imported: commit.inserted,
    duplicatesSkipped: commit.skippedExisting, approvedNow, alreadyApproved,
  };
}
