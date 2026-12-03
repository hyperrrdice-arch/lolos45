import { beforeAll, describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import type Database from "better-sqlite3";
import { createDb } from "@/server/db/db";
import { hashPassword, newId } from "@/server/auth/password";
import { createAttempt, finalizeAttempt, saveResponse, dueReviewSelection, ServiceError } from "@/server/services/attempts";
import { freshCatAvailability } from "@/server/services/availability";
import { getOrCreatePlan, rebuildPlan } from "@/server/services/plans";
import { generateDayPlan } from "@/domain/learning/planner";
import { previewImport, commitImport } from "@/server/services/importer";
import { localDateString } from "@/domain/learning/dates";
import { TOPICS } from "@/domain/exam/taxonomy";

// Brief v1.1 F3 — penerimaan ALR-01..04 di atas bank penuh (1.098 soal).
let db: Database.Database;
const users: Record<string, string> = {};

function makeUser(login: string): string {
  const id = newId("usr_");
  db.prepare("INSERT INTO users(id, login, password_hash, is_admin, created_at) VALUES (?,?,?,?,?)").run(
    id, login, hashPassword("password-12345"), 0, new Date().toISOString(),
  );
  return id;
}

function makeProfile(userId: string, dailyMinutes: number, startDate = "2026-12-01") {
  db.prepare(
    `INSERT INTO study_profiles(user_id, start_date, exam_date, daily_minutes, target_total, target_section_json, threshold_kind, onboarded)
     VALUES (?,?,NULL,?,400,'{"TWK":100,"TIU":120,"TKP":180}','general',1)`,
  ).run(userId, startDate, dailyMinutes);
}

beforeAll(() => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "lolos45-f3-"));
  db = createDb(path.join(dir, "test.sqlite"));
  const seeder = makeUser("seeder");
  for (const t of TOPICS) {
    db.prepare("INSERT OR REPLACE INTO topics(id, section, label, active, rule_version) VALUES (?,?,?,1,'skd-2026-674')").run(t.id, t.section, t.label);
  }
  for (const file of ["data/approved/modul-questions.jsonl", "data/approved/generated-tiu.jsonl", "data/approved/jalurasn-questions.jsonl"]) {
    const preview = previewImport(db, seeder, fs.readFileSync(file, "utf8"));
    expect(preview.invalid).toBe(0);
    commitImport(db, preview.runId);
  }
  users.alr1 = makeUser("alr1");
  users.alr2 = makeUser("alr2");
  users.alr3 = makeUser("alr3");
  users.alr4 = makeUser("alr4");
}, 120_000);

describe("ALR-01 ketersediaan CAT segar per akun konsisten", () => {
  it("baseline 60/65/90 famili = 1 paket; setelah 1 CAT: 30/30/45, defisit TIU 5 di semua pintu", () => {
    const before = freshCatAvailability(db, users.alr1);
    expect(before.families).toEqual({ TWK: 60, TIU: 65, TKP: 90 });
    expect(before.packages).toBe(1);
    expect(before.canStart).toBe(true);

    const { attemptId, count } = createAttempt(db, users.alr1, { mode: "cat" });
    expect(count).toBe(110);
    finalizeAttempt(db, users.alr1, attemptId);

    const after = freshCatAvailability(db, users.alr1);
    expect(after.families).toEqual({ TWK: 30, TIU: 30, TKP: 45 });
    expect(after.packages).toBe(0);
    expect(after.canStart).toBe(false);
    expect(after.deficit.TIU).toBe(5);

    try {
      createAttempt(db, users.alr1, { mode: "cat" });
      expect.unreachable("CAT kedua harus ditolak");
    } catch (e) {
      expect(e).toBeInstanceOf(ServiceError);
      const err = e as ServiceError;
      expect(err.code).toBe("INSUFFICIENT_FRESH_BANK");
      expect((err.details as { deficit: Record<string, number> }).deficit.TIU).toBe(5);
    }
  });
});

describe("ALR-02 ikatan tugas -> attempt", () => {
  it("klik ulang membuka attempt yang sama; finalisasi >=1 jawaban menyelesaikan tugas tepat sekali", () => {
    makeProfile(users.alr2, 120);
    const today = localDateString();
    db.prepare("INSERT INTO plans(user_id, local_date, version, allocated_minutes, generated_at) VALUES (?,?,1,120,?)").run(users.alr2, today, new Date().toISOString());
    const taskId = newId("task_");
    db.prepare(
      "INSERT INTO plan_tasks(id, user_id, local_date, kind, topic_ids_json, reason, minutes, target_count) VALUES (?,?,?,?,?,?,?,?)",
    ).run(taskId, users.alr2, today, "drill", JSON.stringify(["tiu.hitung"]), "LOW_MASTERY", 30, 10);

    const first = createAttempt(db, users.alr2, { mode: "practice", planTaskId: taskId });
    expect(first.count).toBe(10);
    const second = createAttempt(db, users.alr2, { mode: "practice", planTaskId: taskId });
    expect(second.attemptId).toBe(first.attemptId);
    expect(second.reused).toBe(true);

    saveResponse(db, users.alr2, first.attemptId, 0, { optionId: "a", expectedRevision: 0, requestId: "alr2-save-1" });
    finalizeAttempt(db, users.alr2, first.attemptId);
    const done = db.prepare("SELECT status, completed_at FROM plan_tasks WHERE id=?").get(taskId) as { status: string; completed_at: string };
    expect(done.status).toBe("done");
    expect(done.completed_at).toBeTruthy();

    const again = finalizeAttempt(db, users.alr2, first.attemptId);
    expect(again.alreadySubmitted).toBe(true);
    const still = db.prepare("SELECT completed_at FROM plan_tasks WHERE id=?").get(taskId) as { completed_at: string };
    expect(still.completed_at).toBe(done.completed_at);
  });

  it("sesi tanpa jawaban mengembalikan tugas ke pending dan dapat diulang", () => {
    const today = localDateString();
    const taskId = newId("task_");
    db.prepare(
      "INSERT INTO plan_tasks(id, user_id, local_date, kind, topic_ids_json, reason, minutes, target_count) VALUES (?,?,?,?,?,?,?,?)",
    ).run(taskId, users.alr2, today, "drill", JSON.stringify(["tiu.hitung"]), "LOW_MASTERY", 30, 5);
    const { attemptId } = createAttempt(db, users.alr2, { mode: "practice", planTaskId: taskId });
    finalizeAttempt(db, users.alr2, attemptId); // nol jawaban
    const task = db.prepare("SELECT status, attempt_id FROM plan_tasks WHERE id=?").get(taskId) as { status: string; attempt_id: string | null };
    expect(task.status).toBe("pending");
    expect(task.attempt_id).toBeNull();
  });
});

describe("ALR-03 antrean review konsisten", () => {
  it("pratinjau dan sesi memakai seleksi yang sama; holdout belum terekspos tidak bocor", () => {
    const today = localDateString();
    const learning = db
      .prepare(
        `SELECT q.id FROM questions q JOIN question_families f ON f.id=q.family_id
         WHERE q.status='approved' AND f.split='learning' ORDER BY q.id LIMIT 3`,
      )
      .all() as { id: string }[];
    const holdout = db
      .prepare(
        `SELECT q.id FROM questions q JOIN question_families f ON f.id=q.family_id
         WHERE q.status='approved' AND f.split='holdout' ORDER BY q.id LIMIT 1`,
      )
      .get() as { id: string };
    for (const q of learning) {
      db.prepare("INSERT INTO review_queue(user_id, question_id, step, due_date, last_reviewed_at) VALUES (?,?,1,?,?)").run(users.alr3, q.id, today, new Date().toISOString());
    }
    // Holdout yang belum pernah dilihat akun ini TIDAK boleh masuk antrean tampil.
    db.prepare("INSERT INTO review_queue(user_id, question_id, step, due_date, last_reviewed_at) VALUES (?,?,1,?,?)").run(users.alr3, holdout.id, today, new Date().toISOString());

    const selection = dueReviewSelection(db, users.alr3, today);
    expect(selection.total).toBe(3);
    expect(selection.questionIds).toEqual(learning.map((q) => q.id));

    const session = createAttempt(db, users.alr3, { mode: "review", count: 20 });
    expect(session.count).toBe(3);
    const items = db.prepare("SELECT question_id FROM attempt_items WHERE attempt_id=? ORDER BY position").all(session.attemptId) as { question_id: string }[];
    expect(items.map((i) => i.question_id)).toEqual(selection.questionIds);
  });

  it("antrean kosong: total 0 dan pembuatan sesi menolak dengan EMPTY_REVIEW", () => {
    const selection = dueReviewSelection(db, users.alr4, localDateString());
    expect(selection.total).toBe(0);
    expect(() => createAttempt(db, users.alr4, { mode: "review" })).toThrowError(/jatuh tempo/);
  });
});

describe("ALR-04 anggaran planner", () => {
  it("60 menit/hari tidak pernah menjanjikan CAT/diagnostik 100 menit", () => {
    const priorities = TOPICS.map((t) => ({ topicId: t.id, priority: 1, reasonCodes: ["LOW_MASTERY" as const] }));
    const catDay = generateDayPlan({ startDate: "2026-12-01", today: "2026-12-07", dailyMinutes: 60, priorities, hasFreshCatAvailable: true });
    expect(catDay.some((t) => t.kind === "cat" || t.kind === "diagnostic")).toBe(false);
    expect(catDay.reduce((s, t) => s + t.estimatedMinutes, 0)).toBeLessThanOrEqual(60);
    const day1 = generateDayPlan({ startDate: "2026-12-01", today: "2026-12-01", dailyMinutes: 60, priorities, hasFreshCatAvailable: true });
    expect(day1.some((t) => t.kind === "diagnostic")).toBe(false);
    expect(day1.reduce((s, t) => s + t.estimatedMinutes, 0)).toBeLessThanOrEqual(60);
    const catDayFull = generateDayPlan({ startDate: "2026-12-01", today: "2026-12-07", dailyMinutes: 150, priorities, hasFreshCatAvailable: true });
    expect(catDayFull.some((t) => t.kind === "cat" && t.estimatedMinutes === 100)).toBe(true);
  });

  it("setelah 90/90 selesai, susun ulang tidak menciptakan tugas baru", () => {
    makeProfile(users.alr4, 90, "2026-11-30");
    const today = localDateString();
    const plan = getOrCreatePlan(db, users.alr4, today);
    expect(plan).toBeTruthy();
    db.prepare("UPDATE plan_tasks SET status='done', completed_at=? WHERE user_id=? AND local_date=?").run(new Date().toISOString(), users.alr4, today);
    // Samakan total menit tugas selesai menjadi tepat 90 (anggaran penuh).
    const tasks = db.prepare("SELECT id, minutes FROM plan_tasks WHERE user_id=? AND local_date=?").all(users.alr4, today) as { id: string; minutes: number }[];
    const total = tasks.reduce((s, t) => s + t.minutes, 0);
    if (total !== 90 && tasks.length) {
      db.prepare("UPDATE plan_tasks SET minutes=? WHERE id=?").run(tasks[0].minutes + (90 - total), tasks[0].id);
    }
    const rebuilt = rebuildPlan(db, users.alr4, today);
    const pending = rebuilt!.tasks.filter((t) => t.status !== "done");
    expect(pending.length).toBe(0);
    expect(rebuilt!.allocatedMinutes).toBe(plan!.allocatedMinutes);
  });
});
