import { beforeAll, describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import type DatabaseType from "better-sqlite3";
import { createDb } from "@/server/db/db";
import { hashPassword, newId } from "@/server/auth/password";
import { seedSkbUmum } from "@/server/services/skb-umum";
import {
  countEligible, createSkbAttempt, finalizeSkbAttempt, getLessonBySlug,
  listTrackTopics, saveSkbResponse, setTarget,
} from "@/server/services/skb";
import { skbBankQuality } from "@/server/services/skb-import";
import { ServiceError } from "@/server/services/attempts";

// Brief Upgrade SKB F2 — track "SKB Umum (Pengayaan)": konten pilot masuk
// lewat jalur resmi (registry -> impor -> review -> approve), berlabel
// Pengayaan, tanpa simulasi resmi; alur belajar berfungsi di atasnya.
let db: DatabaseType.Database;
let adminId = "";
let userId = "";
const REV = "skb-umum-1";
const DATA_DIR = path.join(process.cwd(), "data", "skb");

function makeUser(login: string, isAdmin = 0): string {
  const id = newId("usr_");
  db.prepare("INSERT INTO users(id, login, password_hash, is_admin, created_at) VALUES (?,?,?,?,?)").run(
    id, login, hashPassword("password-12345"), isAdmin, new Date().toISOString(),
  );
  return id;
}

beforeAll(() => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "lolos45-skb-umum-"));
  db = createDb(path.join(dir, "test.sqlite"));
  adminId = makeUser("admin-umum", 1);
  userId = makeUser("peserta-umum");
}, 60_000);

describe("seed track umum lewat jalur resmi", () => {
  it("registry tersinkron, 50 soal terimpor & ter-approve, idempoten pada larian kedua", () => {
    const first = seedSkbUmum(db, { ownerUserId: adminId, dataDir: DATA_DIR });
    expect(first.sources.inserted).toBe(8);
    expect(first.trackCreated).toBe(true);
    expect(first.topics).toBe(5);
    expect(first.lessons).toBe(5);
    expect(first.imported).toBe(50);
    expect(first.approvedNow).toBe(50);

    const second = seedSkbUmum(db, { ownerUserId: adminId, dataDir: DATA_DIR });
    expect(second.trackCreated).toBe(false);
    expect(second.imported).toBe(0);
    expect(second.approvedNow).toBe(0);
    expect(second.alreadyApproved).toBe(50);

    const total = db.prepare("SELECT COUNT(*) AS n FROM skb_questions WHERE track_revision_id=?").get(REV) as { n: number };
    expect(total.n).toBe(50);
    // Jejak review jujur: tercatat sebagai review internal agent.
    const review = db.prepare("SELECT reviewer, method FROM skb_reviews WHERE question_id='umum-berakhlak-01' LIMIT 1").get() as { reviewer: string; method: string };
    expect(review).toMatchObject({ reviewer: "agent-f2", method: "agent_internal_review" });
    // Jejak impor tercatat sebagai run ter-commit milik admin.
    const run = db.prepare("SELECT stage FROM skb_import_runs WHERE id=?").get(first.importRunId) as { stage: string };
    expect(run.stage).toBe("committed");
  });
});

describe("profil pengayaan: label jelas, tanpa simulasi resmi", () => {
  it("track unverified, questionCount null, semua topik Pengayaan dengan 10 famili latihan & 0 simulasi", () => {
    const overview = listTrackTopics(db, REV);
    expect(overview.verificationStatus).toBe("unverified");
    expect(overview.questionCount).toBeNull();
    expect(overview.topics).toHaveLength(5);
    for (const t of overview.topics) {
      expect(t.coverageLabel).toBe("Pengayaan");
      expect(t.learningFamilies).toBe(10);
      expect(t.simulationFamilies).toBe(0);
      expect(t.lessonSlug).toBeTruthy();
    }
    const lesson = getLessonBySlug(db, "nilai-dasar-berakhlak", REV);
    expect(lesson.coverageLabel).toBe("Pengayaan");
    expect(lesson.goal).toMatch(/tujuh nilai dasar/);
    expect(lesson.learningFamilies).toBe(10);
  });

  it("simulasi ditolak SIMULATION_UNAVAILABLE; latihan bertimer berlabel latihan; latihan 10 soal dapat diselesaikan", () => {
    setTarget(db, userId, { trackRevisionId: REV });
    try {
      createSkbAttempt(db, userId, { mode: "simulation", trackRevisionId: REV });
      expect.unreachable("track pengayaan tidak punya simulasi resmi");
    } catch (e) {
      expect((e as ServiceError).code).toBe("SIMULATION_UNAVAILABLE");
    }
    const timed = createSkbAttempt(db, userId, { mode: "timed_practice", trackRevisionId: REV, topicId: "umum-topic-cat", count: 10 });
    expect(timed.deadlineAt).toBeTruthy();
    finalizeSkbAttempt(db, userId, timed.attemptId);

    const { attemptId, count } = createSkbAttempt(db, userId, { mode: "practice", trackRevisionId: REV, topicId: "umum-topic-berakhlak", count: 10 });
    expect(count).toBe(10);
    for (let p = 0; p < 10; p++) {
      const key = (db.prepare("SELECT answer_option_id FROM skb_attempt_items WHERE attempt_id=? AND position=?").get(attemptId, p) as { answer_option_id: string }).answer_option_id;
      saveSkbResponse(db, userId, attemptId, p, { optionId: key as "a", expectedRevision: 0, requestId: `umum-${p}` });
    }
    const { result } = finalizeSkbAttempt(db, userId, attemptId);
    expect(result.points).toBe(50);
    expect(result.maxPoints).toBe(50);
  });

  it("laporan kualitas: 5 topik x 10 famili learning approved; tidak ada soal approved dari sumber terblokir", () => {
    const quality = skbBankQuality(db);
    const rows = quality.familiesByTopicSplit.filter((r) => r.trackRevisionId === REV);
    expect(rows).toHaveLength(5);
    expect(rows.every((r) => r.split === "learning" && r.families === 10)).toBe(true);
    expect(quality.conditions.approvedUsingBlockedSource).toBe(0);
    expect(countEligible(db, REV, "learning")).toBe(50);
  });
});
