import type Database from "better-sqlite3";
import { createHash } from "node:crypto";
import { FIXTURE_TRACKS, buildFixtureItems } from "@/domain/skb/fixture";
import { SkbQuestionSchema } from "@/domain/skb/question";

// Seed fixture sintetis SKB (Brief Upgrade SKB F1). Idempoten: track yang
// sudah ada dilewati. Setiap item divalidasi SkbQuestionSchema sebelum masuk;
// status approved ditetapkan DI SINI (server), bukan dari berkas — metode
// review tercatat sebagai fixture_seed agar dapat ditelusuri.
export function seedSkbFixture(d: Database.Database): { tracks: number; questions: number; lessons: number } {
  const now = new Date().toISOString();
  let tracks = 0;
  let questions = 0;
  let lessons = 0;
  const items = buildFixtureItems();
  d.transaction(() => {
    d.prepare(
      `INSERT OR IGNORE INTO skb_sources(id, title, publisher, doc_number, url, kind, accessed_at, version, locator, claim_scope, license_status, license_evidence, attribution, reviewer, status, created_at)
       VALUES ('fixture-source-1','Dokumen Fixture Sintetis Lolos45','Lolos45 (sintetis)',NULL,NULL,'fixture',?,'1','aturan sintetis 1','fixture','reference_only','Fixture dibuat di repo untuk pengujian format','Lolos45','system', 'active', ?)`,
    ).run(now, now);
    for (const track of FIXTURE_TRACKS) {
      const exists = d.prepare("SELECT id FROM skb_track_revisions WHERE id=?").get(track.revisionId);
      if (exists) continue;
      tracks++;
      d.prepare("INSERT INTO skb_tracks(id, code, title, created_at) VALUES (?,?,?,?)").run(track.trackId, track.code, track.title, now);
      d.prepare(
        `INSERT INTO skb_track_revisions(id, track_id, version, status, verification_status, question_count, duration_seconds, dominant_calc, profile_label, evidence_json, published_at, created_at)
         VALUES (?,?,1,'published','verified_fixture',?,?,?,?,?,?,?)`,
      ).run(
        track.revisionId, track.trackId, track.questionCount, track.durationSeconds, track.dominantCalc ? 1 : 0,
        track.profileLabel, JSON.stringify([{ id: "fixture-rule-1", locator: "aturan sintetis 1" }]), now, now,
      );
      for (const [ti, topic] of track.topics.entries()) {
        d.prepare(
          "INSERT INTO skb_topics(id, track_revision_id, slug, label, coverage_label, competency, sort_order) VALUES (?,?,?,?,?,?,?)",
        ).run(topic.id, track.revisionId, topic.slug, topic.label, topic.coverageLabel, topic.competency, ti);
        d.prepare("INSERT INTO skb_indicators(id, topic_id, label, sort_order) VALUES (?,?,?,0)").run(topic.indicatorId, topic.id, topic.indicatorLabel);
        if (topic.lesson) {
          lessons++;
          const lessonId = `fixture-lesson-${topic.slug}`;
          d.prepare(
            "INSERT INTO skb_lessons(id, track_revision_id, topic_id, slug, title, status, current_revision, created_at) VALUES (?,?,?,?,?,'published',1,?)",
          ).run(lessonId, track.revisionId, topic.id, topic.slug, topic.lesson.title, now);
          d.prepare(
            `INSERT INTO skb_lesson_revisions(lesson_id, revision, goal, competency, explanation, example, mistakes, summary, source_refs_json)
             VALUES (?,1,?,?,?,?,?,?,?)`,
          ).run(lessonId, topic.lesson.goal, topic.lesson.competency, topic.lesson.explanation, topic.lesson.example, topic.lesson.mistakes, topic.lesson.summary, JSON.stringify(topic.lesson.sourceRefs));
        }
      }
    }
    for (const { question, split } of items) {
      const q = SkbQuestionSchema.parse(question);
      const revExists = d.prepare("SELECT id FROM skb_track_revisions WHERE id=?").get(q.trackRevisionId);
      if (!revExists) throw new Error(`Fixture menunjuk track revision tidak dikenal: ${q.trackRevisionId}`);
      const famExists = d.prepare("SELECT id FROM skb_question_families WHERE id=?").get(q.familyId);
      if (!famExists) {
        d.prepare("INSERT INTO skb_question_families(id, track_revision_id, split, created_at) VALUES (?,?,?,?)").run(q.familyId, q.trackRevisionId, split, now);
      }
      const qExists = d.prepare("SELECT id FROM skb_questions WHERE id=?").get(q.id);
      if (qExists) continue;
      questions++;
      const hash = createHash("sha256").update(JSON.stringify(q)).digest("hex");
      d.prepare(
        "INSERT INTO skb_questions(id, family_id, track_revision_id, topic_id, indicator_id, current_revision, status, origin, created_at) VALUES (?,?,?,?,?,?,'approved','fixture',?)",
      ).run(q.id, q.familyId, q.trackRevisionId, q.topicId, q.indicatorId, q.revision, now);
      d.prepare(
        `INSERT INTO skb_question_revisions(question_id, revision, kind, stem, explanation, answer_option_id, option_order, difficulty, rationales_json, source_refs_json, content_hash)
         VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
      ).run(q.id, q.revision, q.kind, q.stem, q.explanation, q.answerOptionId, q.optionOrder, q.difficulty, JSON.stringify(q.rationales), JSON.stringify(q.sourceRefs), hash);
      for (const opt of q.options) {
        d.prepare("INSERT INTO skb_question_options(question_id, revision, option_id, text) VALUES (?,?,?,?)").run(q.id, q.revision, opt.id, opt.text);
      }
      d.prepare(
        "INSERT INTO skb_reviews(id, question_id, revision, reviewer, method, verdict, reason, created_at) VALUES (?,?,?,?,?,'approved',?,?)",
      ).run(`rev-${q.id}-${q.revision}`, q.id, q.revision, "system", "fixture_seed", "Fixture sintetis: kunci dihitung generator deterministik di src/domain/skb/fixture.ts", now);
    }
  })();
  return { tracks, questions, lessons };
}
