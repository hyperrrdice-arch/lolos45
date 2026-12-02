import { beforeAll, describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import type Database from "better-sqlite3";
import { createDb } from "@/server/db/db";
import { hashPassword, newId } from "@/server/auth/password";
import { createAttempt, saveResponse, finalizeAttempt, getItem, ServiceError } from "@/server/services/attempts";
import { previewImport, commitImport } from "@/server/services/importer";
import { loadQuestion } from "@/server/services/questions";
import { topicStats, readiness } from "@/server/services/stats";
import { updateStudyProfile, readStudyProfile } from "@/server/services/profile";
import { TOPICS } from "@/domain/exam/taxonomy";

// Brief v1.1 F2: HSL-01 (revisi historis), penanda revisi cacat, kesiapan bersih.
let db: Database.Database;
let userId: string;

beforeAll(() => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "lolos45-v11-"));
  db = createDb(path.join(dir, "test.sqlite"));
  userId = newId("usr_");
  db.prepare("INSERT INTO users(id, login, password_hash, is_admin, created_at) VALUES (?,?,?,?,?)").run(
    userId, "tester11", hashPassword("password-12345"), 1, new Date().toISOString(),
  );
  for (const t of TOPICS) {
    db.prepare("INSERT OR REPLACE INTO topics(id, section, label, active, rule_version) VALUES (?,?,?,1,'skd-2026-674')").run(t.id, t.section, t.label);
  }
  for (const file of ["data/approved/modul-questions.jsonl", "data/approved/generated-tiu.jsonl"]) {
    const preview = previewImport(db, userId, fs.readFileSync(file, "utf8"));
    expect(preview.invalid).toBe(0);
    commitImport(db, preview.runId);
  }
});

describe("HSL-01: attempt lama membaca revisi yang tercatat, bukan revisi aktif", () => {
  it("publikasi revisi 2 tidak mengubah tampilan dan kunci attempt lama", () => {
    const att = createAttempt(db, userId, { mode: "practice", topicId: "tiu.hitung", count: 5 });
    const before = getItem(db, userId, att.attemptId, 0);
    const qid = before.questionId;
    const oldStem = before.stem;

    // Publikasikan revisi 2 dengan stem dan kunci berbeda (meniru jalur koreksi).
    const rev1 = db.prepare("SELECT * FROM question_revisions WHERE question_id=? AND revision=1").get(qid) as Record<string, unknown>;
    const opts = db.prepare("SELECT * FROM question_options WHERE question_id=? AND revision=1 ORDER BY option_id").all(qid) as Record<string, unknown>[];
    const wrongKey = opts.find((o) => o.option_id !== rev1.correct_option_id)!.option_id as string;
    db.transaction(() => {
      db.prepare(
        `INSERT INTO question_revisions(question_id, revision, section, topic_id, difficulty, stem, explanation, correct_option_id, source_refs_json, review_method, review_status, rule_version, content_hash)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      ).run(qid, 2, rev1.section, rev1.topic_id, rev1.difficulty, "STEM REVISI DUA — sudah dikoreksi", "Penjelasan revisi dua.", wrongKey, rev1.source_refs_json, rev1.review_method, "approved", rev1.rule_version, "hash-rev2-uji");
      for (const o of opts) {
        db.prepare("INSERT INTO question_options(question_id, revision, option_id, text, score, rationale) VALUES (?,?,?,?,?,?)")
          .run(qid, 2, o.option_id, o.text, o.score, o.rationale);
      }
      db.prepare("UPDATE questions SET current_revision=2 WHERE id=?").run(qid);
    })();

    // Bank aktif kini membaca revisi 2...
    expect(loadQuestion(db, qid)?.stem).toBe("STEM REVISI DUA — sudah dikoreksi");
    // ...tetapi attempt lama tetap pada revisi 1.
    const after = getItem(db, userId, att.attemptId, 0);
    expect(after.revision).toBe(1);
    expect(after.stem).toBe(oldStem);
    expect(after.historyLimited).toBe(false);

    // Jawab memakai kunci revisi 1, finalisasi: skor dari snapshot semula.
    const key1 = rev1.correct_option_id as string;
    saveResponse(db, userId, att.attemptId, 0, { optionId: key1 as "a", flagged: false, confidence: null, expectedRevision: 0, requestId: "hsl01-save-1" });
    const fin = finalizeAttempt(db, userId, att.attemptId);
    expect(fin.result.total).toBe(5);
    const review = getItem(db, userId, att.attemptId, 0) as { correctOptionId?: string; stem: string };
    expect(review.correctOptionId).toBe(key1);
    expect(review.stem).toBe(oldStem);
  });
});

describe("kontrak simpan CAT-02/CAT-03 (Brief v1.1 F2)", () => {
  it("retry requestId sama: revisi naik sekali; isi/posisi berbeda -> 409; kolom tak dikirim dipertahankan", () => {
    const att = createAttempt(db, userId, { mode: "practice", topicId: "tiu.perbandingan", count: 3 });
    const first = saveResponse(db, userId, att.attemptId, 0, { optionId: "a", flagged: true, expectedRevision: 0, requestId: "cat02-req-1" });
    expect(first).toMatchObject({ revision: 1, duplicate: false, optionId: "a", flagged: true });

    // Retry identik (respons hilang di jaringan): tidak menaikkan revisi lagi.
    const replay = saveResponse(db, userId, att.attemptId, 0, { optionId: "a", flagged: true, expectedRevision: 0, requestId: "cat02-req-1" });
    expect(replay).toMatchObject({ revision: 1, duplicate: true, optionId: "a", flagged: true });

    // requestId sama, isi berbeda -> 409.
    expect(() =>
      saveResponse(db, userId, att.attemptId, 0, { optionId: "b", flagged: true, expectedRevision: 0, requestId: "cat02-req-1" }),
    ).toThrowError(expect.objectContaining({ code: "REQUEST_ID_REUSED", status: 409 }));
    // requestId sama, posisi berbeda -> 409.
    expect(() =>
      saveResponse(db, userId, att.attemptId, 1, { optionId: "a", flagged: true, expectedRevision: 0, requestId: "cat02-req-1" }),
    ).toThrowError(expect.objectContaining({ code: "REQUEST_ID_REUSED", status: 409 }));

    // Kolom yang tidak dikirim dipertahankan (flagged tetap true), null eksplisit mengosongkan.
    const second = saveResponse(db, userId, att.attemptId, 0, { optionId: "c", expectedRevision: 1, requestId: "cat02-req-2" });
    expect(second).toMatchObject({ revision: 2, optionId: "c", flagged: true });
    const third = saveResponse(db, userId, att.attemptId, 0, { optionId: null, expectedRevision: 2, requestId: "cat02-req-3" });
    expect(third).toMatchObject({ revision: 3, optionId: null, flagged: true });

    // Konflik revisi basi: 409 membawa keadaan kanonik server.
    try {
      saveResponse(db, userId, att.attemptId, 0, { optionId: "d", expectedRevision: 0, requestId: "cat02-req-4" });
      expect.unreachable("seharusnya konflik");
    } catch (e) {
      const err = e as ServiceError;
      expect(err.code).toBe("CONFLICT");
      expect(err.details).toMatchObject({ currentRevision: 3, savedOptionId: null, savedFlagged: true });
    }
  });

  it("CAT-03: simpan tepat sebelum tenggat diterima; pada tenggat ditolak 410; submit ganda identik", () => {
    const att = createAttempt(db, userId, { mode: "diagnostic" });
    const item0 = getItem(db, userId, att.attemptId, 0);
    const saved = saveResponse(db, userId, att.attemptId, 0, { optionId: "a", expectedRevision: 0, requestId: "cat03-req-1" });
    expect(saved.revision).toBe(1);
    // Geser tenggat ke masa lalu: mutasi baru harus 410 dan attempt terfinalisasi dari jawaban tersimpan.
    db.prepare("UPDATE attempts SET deadline_at=? WHERE id=?").run(new Date(Date.now() - 1000).toISOString(), att.attemptId);
    expect(() =>
      saveResponse(db, userId, att.attemptId, 1, { optionId: "b", expectedRevision: 0, requestId: "cat03-req-2" }),
    ).toThrowError(expect.objectContaining({ code: "EXPIRED", status: 410 }));
    // Replay requestId yang sudah tersimpan tetap mengembalikan bukti lama walau sudah lewat tenggat.
    const replay = saveResponse(db, userId, att.attemptId, 0, { optionId: "a", expectedRevision: 0, requestId: "cat03-req-1" });
    expect(replay).toMatchObject({ duplicate: true, optionId: "a" });
    const fin1 = finalizeAttempt(db, userId, att.attemptId);
    const fin2 = finalizeAttempt(db, userId, att.attemptId);
    expect(fin2.alreadySubmitted).toBe(true);
    expect(fin2.result).toEqual(fin1.result);
    expect(item0.questionId).toBeTruthy();
  });
});

describe("Pengaturan SET-01/SET-02 (Brief v1.1 F2)", () => {
  it("SET-01: perubahan tersimpan kanonik dan terbaca ulang; examDate null mengosongkan", () => {
    const created = updateStudyProfile(db, userId, {
      startDate: "2026-12-01", examDate: "2027-01-14", dailyMinutes: 150,
      targetTotal: 470, targetSection: { TWK: 120, TIU: 150, TKP: 200 }, thresholdKind: "general",
    });
    expect(created.dailyMinutes).toBe(150);
    const updated = updateStudyProfile(db, userId, { dailyMinutes: 60, targetTotal: 450, examDate: "2027-01-10" });
    expect(updated).toMatchObject({ dailyMinutes: 60, targetTotal: 450, examDate: "2027-01-10", startDate: "2026-12-01" });
    const reread = readStudyProfile(db, userId)!;
    expect(reread.dailyMinutes).toBe(60);
    expect(reread.targetSection).toEqual({ TWK: 120, TIU: 150, TKP: 200 });
    const cleared = updateStudyProfile(db, userId, { examDate: null });
    expect(cleared.examDate).toBeNull();
  });

  it("SET-02: 30 Februari, target TIU 176, dan ujian sebelum mulai ditolak tanpa simpan sebagian", () => {
    const before = readStudyProfile(db, userId)!;
    expect(() => updateStudyProfile(db, userId, { startDate: "2027-02-30" })).toThrowError();
    expect(() => updateStudyProfile(db, userId, { targetSection: { TWK: 120, TIU: 176, TKP: 200 } })).toThrowError();
    expect(() => updateStudyProfile(db, userId, { examDate: "2026-11-01" })).toThrowError(
      expect.objectContaining({ code: "VALIDATION", status: 422 }),
    );
    expect(() => updateStudyProfile(db, userId, { timezone: "Asia/Jakarta" } as Record<string, unknown>)).toThrowError();
    expect(readStudyProfile(db, userId)).toEqual(before);
  });
});

describe("revisi cacat: dikeluarkan dari penguasaan dan kesiapan", () => {
  it("item pada revisi cacat tidak masuk sampel mastery topiknya", () => {
    const att = createAttempt(db, userId, { mode: "practice", topicId: "tiu.deret", count: 5 });
    const item0 = getItem(db, userId, att.attemptId, 0);
    const topicBefore = topicStats(db, userId).find((t) => t.topicId === "tiu.deret")!;
    saveResponse(db, userId, att.attemptId, 0, { optionId: "a", flagged: false, confidence: null, expectedRevision: 0, requestId: "def-save-1" });
    finalizeAttempt(db, userId, att.attemptId);
    const topicWith = topicStats(db, userId).find((t) => t.topicId === "tiu.deret")!;
    // Finalisasi menilai semua 5 item attempt -> 5 pertemuan pertama baru.
    expect(topicWith.mastery.n).toBe(topicBefore.mastery.n + 5);

    // Tandai revisi item itu cacat + attempt-nya berpenanda kualitas.
    db.prepare("INSERT INTO defective_revisions(question_id, revision, reason, marked_at) VALUES (?,?,?,?)")
      .run(item0.questionId, item0.revision, "Uji: kunci terbukti salah", new Date().toISOString());
    db.prepare("UPDATE attempts SET quality_flag='defective_revision' WHERE id=?").run(att.attemptId);
    const topicAfter = topicStats(db, userId).find((t) => t.topicId === "tiu.deret")!;
    expect(topicAfter.mastery.n).toBe(topicWith.mastery.n - 1);
  });

  it("attempt CAT berpenanda kualitas tidak dihitung kesiapan", () => {
    // Tiga CAT fresh sintetis langsung di tabel (menguji filter readiness).
    const mk = (total: number, flag: string | null) => {
      const id = newId("att_");
      db.prepare(
        `INSERT INTO attempts(id, user_id, mode, freshness, profile_snapshot_json, started_at, deadline_at, status, selection_seed, score_snapshot_json, quality_flag)
         VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
      ).run(id, userId, "cat", "fresh", "{}", new Date().toISOString(), null, "submitted", 1,
        JSON.stringify({ bySection: { TWK: 100, TIU: 120, TKP: 200 }, total, answered: 110, blank: 0, byTopic: {}, finalizedAt: new Date().toISOString() }), flag);
    };
    mk(480, null); mk(470, null); mk(460, "defective_revision");
    const r = readiness(db, userId);
    // Hanya 2 sampel bersih -> belum cukup (yang berpenanda dikeluarkan).
    expect(r.status).toBe("insufficient");
    expect(r.sample).toBe(2);
  });
});
