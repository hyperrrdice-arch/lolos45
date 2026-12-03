import { beforeAll, describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import Database from "better-sqlite3";
import type DatabaseType from "better-sqlite3";
import { createDb } from "@/server/db/db";
import { hashPassword, newId } from "@/server/auth/password";
import { seedSkbFixture } from "@/server/services/skb-fixture";
import {
  countEligible, createSkbAttempt, finalizeSkbAttempt, getCurrentTarget, getLessonBySlug,
  getSkbItem, getSkbProgress, getSkbResult, listTrackTopics, publishSkbRevision,
  quarantineSkbQuestion, saveSkbResponse, setTarget, skbAttemptMeta,
} from "@/server/services/skb";
import { ServiceError } from "@/server/services/attempts";

// Brief Upgrade SKB F1 — penerimaan SKB-01, 02, 03, 05 (fixture), 06, 07, 08,
// 10 (bagian migrasi) di atas fixture sintetis. SKB-04 & SKB-09 penuh = F2.
let db: DatabaseType.Database;
const users: Record<string, string> = {};
const REV_A = "fixture-track-1";
const REV_B = "fixture-track-b-1";

function makeUser(login: string, isAdmin = 0): string {
  const id = newId("usr_");
  db.prepare("INSERT INTO users(id, login, password_hash, is_admin, created_at) VALUES (?,?,?,?,?)").run(
    id, login, hashPassword("password-12345"), isAdmin, new Date().toISOString(),
  );
  return id;
}

function keyOf(attemptId: string, position: number): string {
  const row = db.prepare("SELECT answer_option_id FROM skb_attempt_items WHERE attempt_id=? AND position=?").get(attemptId, position) as { answer_option_id: string };
  return row.answer_option_id;
}

function answerAllCorrectly(attemptId: string, count: number, tag: string) {
  for (let p = 0; p < count; p++) {
    saveSkbResponse(db, currentUserId, attemptId, p, { optionId: keyOf(attemptId, p) as "a", expectedRevision: 0, requestId: `${tag}-${p}` });
  }
}
let currentUserId = "";

beforeAll(() => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "lolos45-skb-"));
  db = createDb(path.join(dir, "test.sqlite"));
  const seeded = seedSkbFixture(db);
  expect(seeded.tracks).toBe(2);
  expect(seeded.questions).toBe(208);
  const again = seedSkbFixture(db); // idempoten
  expect(again.questions).toBe(0);
  users.a = makeUser("skb-a");
  users.b = makeUser("skb-b");
  users.admin = makeUser("skb-admin", 1);
}, 60_000);

describe("SKB-01 target kosong & manual belum terverifikasi", () => {
  it("belum pilih target -> null; target manual -> unverified tanpa track", () => {
    expect(getCurrentTarget(db, users.a)).toBeNull();
    const t = setTarget(db, users.a, { positionName: "Jabatan Sintetis", agency: "Instansi Sintetis", procurementYear: 2026 });
    expect(t.verificationStatus).toBe("unverified");
    expect(t.trackRevisionId).toBeNull();
    expect(getCurrentTarget(db, users.a)?.id).toBe(t.id);
  });

  it("materi topik tanpa pelajaran -> 404 materi belum tersedia; topik kosong stok 0", () => {
    expect(() => getLessonBySlug(db, "arsip-simulasi")).toThrowError(/Materi belum tersedia/);
    const topics = listTrackTopics(db, REV_A);
    const kosong = topics.topics.find((t) => t.slug === "topik-kosong-simulasi");
    expect(kosong?.learningFamilies).toBe(0);
    expect(kosong?.lessonSlug).toBe("topik-kosong-simulasi");
  });
});

describe("SKB-03 minta 10 stok 6", () => {
  it("INSUFFICIENT_BANK tanpa sesi; mulai 6 -> skor /6; tanpa soal profil lain", () => {
    currentUserId = users.a;
    setTarget(db, users.a, { trackRevisionId: REV_A });
    const before = (db.prepare("SELECT COUNT(*) AS n FROM skb_attempts WHERE user_id=?").get(users.a) as { n: number }).n;
    try {
      createSkbAttempt(db, users.a, { mode: "practice", trackRevisionId: REV_A, topicId: "fixture-topic-hitung", count: 10 });
      expect.unreachable("harus INSUFFICIENT_BANK");
    } catch (e) {
      expect(e).toBeInstanceOf(ServiceError);
      const err = e as ServiceError;
      expect(err.code).toBe("INSUFFICIENT_BANK");
      expect(err.details).toMatchObject({ requested: 10, available: 6 });
    }
    const afterFail = (db.prepare("SELECT COUNT(*) AS n FROM skb_attempts WHERE user_id=?").get(users.a) as { n: number }).n;
    expect(afterFail).toBe(before);

    const { attemptId, count } = createSkbAttempt(db, users.a, { mode: "practice", trackRevisionId: REV_A, topicId: "fixture-topic-hitung", count: 6 });
    expect(count).toBe(6);
    const foreign = db
      .prepare("SELECT COUNT(*) AS n FROM skb_attempt_items ai JOIN skb_questions q ON q.id=ai.question_id WHERE ai.attempt_id=? AND q.track_revision_id<>?")
      .get(attemptId, REV_A) as { n: number };
    expect(foreign.n).toBe(0);
    answerAllCorrectly(attemptId, 6, "skb03");
    const { result } = finalizeSkbAttempt(db, users.a, attemptId);
    expect(result.totalItems).toBe(6);
    expect(result.points).toBe(30);
    expect(result.maxPoints).toBe(30);
    expect(result.percent).toBe(100);
  });
});

describe("SKB-02 dua profil terpisah", () => {
  it("pindah target mengubah stok layak; histori per profil tetap terpisah", () => {
    const topicsA = listTrackTopics(db, REV_A);
    expect(topicsA.topics.find((t) => t.topicId === "fixture-topic-prosedur")?.learningFamilies).toBe(12);
    setTarget(db, users.a, { trackRevisionId: REV_B });
    expect(getCurrentTarget(db, users.a)?.trackRevisionId).toBe(REV_B);
    const topicsB = listTrackTopics(db, REV_B);
    expect(topicsB.topics.every((t) => t.learningFamilies === 0)).toBe(true);
    // Latihan di profil B tidak meminjam soal profil A.
    try {
      createSkbAttempt(db, users.a, { mode: "practice", trackRevisionId: REV_B, topicId: "fixture-topic-umum-b", count: 10 });
      expect.unreachable("stok B kosong");
    } catch (e) {
      expect((e as ServiceError).details).toMatchObject({ available: 0 });
    }
    const progress = getSkbProgress(db, users.a);
    const trackAProgress = progress.tracks.find((t) => t.trackRevisionId === REV_A);
    const trackBProgress = progress.tracks.find((t) => t.trackRevisionId === REV_B);
    expect(trackAProgress?.finalizedAttempts).toBe(1); // sesi SKB-03 tetap tercatat di A
    expect(trackBProgress?.attempts).toBe(0);
    setTarget(db, users.a, { trackRevisionId: REV_A });
    const back = getSkbProgress(db, users.a);
    expect(back.tracks.find((t) => t.trackRevisionId === REV_A)?.finalizedAttempts).toBe(1);
  });
});

describe("SKB-05 simulasi fixture & profil belum terverifikasi", () => {
  it("profil A: 80 item tepat, deadline 90 menit, maks 400; profil B: 100 item, maks 500", () => {
    const simA = createSkbAttempt(db, users.a, { mode: "simulation", trackRevisionId: REV_A });
    expect(simA.count).toBe(80);
    const metaA = skbAttemptMeta(db, users.a, simA.attemptId);
    expect(metaA.rules.questionCount).toBe(80);
    expect(metaA.rules.durationSeconds).toBe(5400);
    expect(metaA.rules.maxScore).toBe(400);
    expect(new Date(metaA.deadlineAt!).getTime() - new Date(metaA.startedAt).getTime()).toBe(5400_000);
    finalizeSkbAttempt(db, users.a, simA.attemptId);

    const simB = createSkbAttempt(db, users.a, { mode: "simulation", trackRevisionId: REV_B });
    expect(simB.count).toBe(100);
    expect(skbAttemptMeta(db, users.a, simB.attemptId).rules.maxScore).toBe(500);
    finalizeSkbAttempt(db, users.a, simB.attemptId);
  });

  it("profil belum terverifikasi -> simulasi tidak tersedia; latihan bertimer berlabel jelas", () => {
    const now = new Date().toISOString();
    db.prepare("INSERT INTO skb_tracks(id, code, title, created_at) VALUES ('track-x','X','Profil X',?)").run(now);
    db.prepare(
      "INSERT INTO skb_track_revisions(id, track_id, version, status, verification_status, question_count, duration_seconds, dominant_calc, profile_label, created_at) VALUES ('track-x-1','track-x',1,'published','unverified',80,5400,0,'Profil X belum terverifikasi',?)",
    ).run(now);
    try {
      createSkbAttempt(db, users.a, { mode: "simulation", trackRevisionId: "track-x-1" });
      expect.unreachable("profil belum terverifikasi");
    } catch (e) {
      expect((e as ServiceError).code).toBe("SIMULATION_UNAVAILABLE");
      expect((e as ServiceError).details).toMatchObject({ reason: "PROFILE_UNVERIFIED" });
    }
    const timed = createSkbAttempt(db, users.a, { mode: "timed_practice", trackRevisionId: REV_A, topicId: "fixture-topic-prosedur", count: 5 });
    const meta = skbAttemptMeta(db, users.a, timed.attemptId);
    expect(meta.deadlineAt).toBeTruthy();
    expect(meta.rules.modeLabel).toContain("Latihan bertimer");
    finalizeSkbAttempt(db, users.a, timed.attemptId);
  });
});

describe("SKB-06 simpan idempoten, konflik, deadline, finalisasi sekali, DTO tanpa kunci", () => {
  it("alur revisi monoton + requestId terikat isi", () => {
    const { attemptId } = createSkbAttempt(db, users.a, { mode: "practice", trackRevisionId: REV_A, topicId: "fixture-topic-prosedur", count: 3 });
    const dto = getSkbItem(db, users.a, attemptId, 0);
    expect(dto).not.toHaveProperty("answerOptionId");
    expect(dto).not.toHaveProperty("explanation");
    const key = keyOf(attemptId, 0);
    const first = saveSkbResponse(db, users.a, attemptId, 0, { optionId: key as "a", expectedRevision: 0, requestId: "skb06-r1" });
    expect(first.revision).toBe(1);
    const retry = saveSkbResponse(db, users.a, attemptId, 0, { optionId: key as "a", expectedRevision: 0, requestId: "skb06-r1" });
    expect(retry.duplicate).toBe(true);
    expect(retry.revision).toBe(1);
    const other = key === "a" ? "b" : "a";
    try {
      saveSkbResponse(db, users.a, attemptId, 0, { optionId: other as "a", expectedRevision: 1, requestId: "skb06-r1" });
      expect.unreachable("requestId beda isi");
    } catch (e) {
      expect((e as ServiceError).code).toBe("REQUEST_ID_REUSED");
    }
    try {
      saveSkbResponse(db, users.a, attemptId, 0, { optionId: other as "a", expectedRevision: 0, requestId: "skb06-r2" });
      expect.unreachable("revisi basi dari tab lain");
    } catch (e) {
      const err = e as ServiceError;
      expect(err.code).toBe("CONFLICT");
      expect(err.details).toMatchObject({ currentRevision: 1, savedOptionId: key });
    }
    const second = saveSkbResponse(db, users.a, attemptId, 0, { optionId: other as "a", expectedRevision: 1, requestId: "skb06-r3" });
    expect(second.revision).toBe(2);
    const fin1 = finalizeSkbAttempt(db, users.a, attemptId);
    const fin2 = finalizeSkbAttempt(db, users.a, attemptId);
    expect(fin1.alreadySubmitted).toBe(false);
    expect(fin2.alreadySubmitted).toBe(true);
    expect(fin2.result).toEqual(fin1.result);
  });

  it("mutasi pada/setelah deadline ditolak dan sesi difinalisasi dari jawaban tersimpan", () => {
    const { attemptId } = createSkbAttempt(db, users.a, { mode: "timed_practice", trackRevisionId: REV_A, topicId: "fixture-topic-prosedur", count: 2 });
    saveSkbResponse(db, users.a, attemptId, 0, { optionId: keyOf(attemptId, 0) as "a", expectedRevision: 0, requestId: "skb06-d1" });
    db.prepare("UPDATE skb_attempts SET deadline_at=? WHERE id=?").run(new Date(Date.now() - 1000).toISOString(), attemptId);
    try {
      saveSkbResponse(db, users.a, attemptId, 1, { optionId: "a", expectedRevision: 0, requestId: "skb06-d2" });
      expect.unreachable("setelah deadline");
    } catch (e) {
      expect((e as ServiceError).code).toBe("EXPIRED");
    }
    const result = getSkbResult(db, users.a, attemptId);
    expect(result.status).toBe("expired");
    expect(result.result.correct).toBe(1);
    expect(result.result.points).toBe(5);
  });
});

describe("SKB-07 revisi & karantina sesudah sesi", () => {
  it("sesi lama membaca revisi asal + skor snapshot; sesi baru mengikuti revisi aktif; karantina mengurangi stok baru", () => {
    currentUserId = users.b;
    setTarget(db, users.b, { trackRevisionId: REV_A });
    const { attemptId } = createSkbAttempt(db, users.b, { mode: "practice", trackRevisionId: REV_A, topicId: "fixture-topic-logika", count: 10 });
    const item0 = getSkbItem(db, users.b, attemptId, 0);
    const questionId = item0.questionId;
    answerAllCorrectly(attemptId, 10, "skb07");
    const fin = finalizeSkbAttempt(db, users.b, attemptId);
    expect(fin.result.points).toBe(50);
    const beforeResult = getSkbResult(db, users.b, attemptId);
    const stemBefore = (beforeResult.items[0] as { stem: string }).stem;

    const oldKey = keyOf(attemptId, 0);
    const newKey = oldKey === "a" ? "b" : "a";
    const options = (beforeResult.items[0] as { options: { id: string; text: string }[] }).options;
    publishSkbRevision(db, questionId, {
      stem: "STEM REVISI BARU SINTETIS",
      explanation: "Pembahasan revisi baru sintetis.",
      answerOptionId: newKey,
      rationales: Object.fromEntries(options.map((o) => [o.id, "rasional revisi"])),
      sourceRefs: [{ id: "fixture-rule-1", locator: "aturan sintetis 1" }],
      options,
    }, "reviewer-uji", "uji SKB-07");

    const afterResult = getSkbResult(db, users.b, attemptId);
    expect((afterResult.items[0] as { stem: string }).stem).toBe(stemBefore);
    expect(afterResult.result.points).toBe(50);
    expect(afterResult.qualityNotes.some((n) => n.position === 0)).toBe(true);

    // Sesi baru pada topik yang sama memakai revisi 2 untuk soal itu.
    const second = createSkbAttempt(db, users.b, { mode: "practice", trackRevisionId: REV_A, topicId: "fixture-topic-logika", count: 10 });
    const row = db.prepare("SELECT revision, answer_option_id FROM skb_attempt_items WHERE attempt_id=? AND question_id=?").get(second.attemptId, questionId) as { revision: number; answer_option_id: string };
    expect(row.revision).toBe(2);
    expect(row.answer_option_id).toBe(newKey);
    finalizeSkbAttempt(db, users.b, second.attemptId);

    // Karantina: stok sesi baru berkurang, riwayat lama tidak berubah.
    const stokBefore = countEligible(db, REV_A, "learning", "fixture-topic-prosedur");
    const anyProsedur = db.prepare("SELECT id FROM skb_questions WHERE topic_id='fixture-topic-prosedur' AND status='approved' LIMIT 1").get() as { id: string };
    quarantineSkbQuestion(db, anyProsedur.id, "reviewer-uji", "uji SKB-07 karantina");
    expect(countEligible(db, REV_A, "learning", "fixture-topic-prosedur")).toBe(stokBefore - 1);
    expect(getSkbResult(db, users.b, attemptId).result.points).toBe(50);
  });
});

describe("SKB-08 isolasi akun", () => {
  it("akun lain mendapat 404 untuk sesi, item, dan simpan", () => {
    const { attemptId } = createSkbAttempt(db, users.a, { mode: "practice", trackRevisionId: REV_A, topicId: "fixture-topic-prosedur", count: 2 });
    expect(() => skbAttemptMeta(db, users.b, attemptId)).toThrowError(/tidak ditemukan/);
    expect(() => getSkbItem(db, users.b, attemptId, 0)).toThrowError(/tidak ditemukan/);
    expect(() => saveSkbResponse(db, users.b, attemptId, 0, { optionId: "a", expectedRevision: 0, requestId: "skb08-x" })).toThrowError(/tidak ditemukan/);
    expect(() => getSkbResult(db, users.b, attemptId)).toThrowError(/tidak ditemukan/);
    finalizeSkbAttempt(db, users.a, attemptId);
    // Tabel SKD tetap utuh sesudah migrasi 004.
    const skdAttempts = db.prepare("SELECT COUNT(*) AS n FROM attempts").get() as { n: number };
    expect(skdAttempts.n).toBe(0);
    expect(db.prepare("SELECT COUNT(*) AS n FROM users").get() as { n: number }).toMatchObject({ n: 3 });
  });
});

describe("SKB-10 (bagian) migrasi 004 di atas DB berisi data SKD", () => {
  it("integrity + foreign_key_check lulus dan rekor SKD lama tetap terbaca", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "lolos45-skb10-"));
    const file = path.join(dir, "copy.sqlite");
    // DB "lama": hanya migrasi 001-003, berisi satu pengguna SKD.
    const raw = new Database(file);
    raw.exec("CREATE TABLE schema_migrations (version INTEGER PRIMARY KEY, applied_at TEXT NOT NULL)");
    const migDir = path.join(process.cwd(), "src/db/migrations");
    for (const f of ["001_init.sql", "002_v11.sql", "003_packages.sql"]) {
      raw.exec(fs.readFileSync(path.join(migDir, f), "utf8"));
      raw.prepare("INSERT INTO schema_migrations(version, applied_at) VALUES (?,?)").run(parseInt(f.split("_")[0], 10), new Date().toISOString());
    }
    const uid = newId("usr_");
    raw.prepare("INSERT INTO users(id, login, password_hash, is_admin, created_at) VALUES (?,?,?,?,?)").run(uid, "pemilik-lama", hashPassword("password-12345"), 1, new Date().toISOString());
    raw.close();
    // Upgrade lewat runner migrasi repo (menjalankan 004 + 005 F2).
    const upgraded = createDb(file);
    const versions = upgraded.prepare("SELECT version FROM schema_migrations ORDER BY version").all() as { version: number }[];
    expect(versions.map((v) => v.version)).toEqual([1, 2, 3, 4, 5]);
    expect(upgraded.pragma("integrity_check", { simple: true })).toBe("ok");
    expect(upgraded.pragma("foreign_key_check")).toEqual([]);
    const user = upgraded.prepare("SELECT login FROM users WHERE id=?").get(uid) as { login: string };
    expect(user.login).toBe("pemilik-lama");
    const seeded = seedSkbFixture(upgraded);
    expect(seeded.questions).toBe(208);
    upgraded.close();
    // Restore tingkat berkas: salinan DB dibuka kembali, rekor lama + SKB terbaca.
    const restoredFile = path.join(dir, "restored.sqlite");
    fs.copyFileSync(file, restoredFile);
    const restored = createDb(restoredFile);
    expect(restored.pragma("integrity_check", { simple: true })).toBe("ok");
    expect((restored.prepare("SELECT login FROM users WHERE id=?").get(uid) as { login: string }).login).toBe("pemilik-lama");
    expect((restored.prepare("SELECT COUNT(*) AS n FROM skb_questions").get() as { n: number }).n).toBe(208);
    restored.close();
  });
});
