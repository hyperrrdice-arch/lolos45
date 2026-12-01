import { beforeAll, describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import type Database from "better-sqlite3";
import { createDb } from "@/server/db/db";
import { hashPassword, newId } from "@/server/auth/password";
import { createAttempt, saveResponse, checkPractice, finalizeAttempt, getItem, attemptMeta, ServiceError } from "@/server/services/attempts";
import { previewImport, commitImport } from "@/server/services/importer";
import { askTutor } from "@/server/services/tutor";
import { seedLessons } from "@/server/services/lessons-seed";
import { TOPICS } from "@/domain/exam/taxonomy";

// Integrasi C01-C07, A01, D07 atas database sementara dengan bank hasil seed asli.
let db: Database.Database;
let userId: string;

beforeAll(() => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "lolos45-it-"));
  db = createDb(path.join(dir, "test.sqlite"));
  userId = newId("usr_");
  db.prepare("INSERT INTO users(id, login, password_hash, is_admin, created_at) VALUES (?,?,?,?,?)").run(
    userId, "tester", hashPassword("password-12345"), 1, new Date().toISOString(),
  );
  for (const t of TOPICS) {
    db.prepare("INSERT OR REPLACE INTO topics(id, section, label, active, rule_version) VALUES (?,?,?,1,'skd-2026-674')").run(t.id, t.section, t.label);
  }
  // Muat bank approved memakai importer (jalur yang sama dengan CLI/UI).
  for (const file of ["data/approved/modul-questions.jsonl", "data/approved/generated-tiu.jsonl"]) {
    const text = fs.readFileSync(file, "utf8");
    const preview = previewImport(db, userId, text);
    expect(preview.invalid).toBe(0);
    commitImport(db, preview.runId);
  }
  seedLessons(db);
});

describe("bank ter-seed", () => {
  it("197 soal approved termuat", () => {
    const n = db.prepare("SELECT COUNT(*) as n FROM questions WHERE status='approved'").get() as { n: number };
    expect(n.n).toBe(197);
  });
  it("holdout hanya TIU (29) — CAT fresh harus menolak dengan defisit eksplisit (C07)", () => {
    try {
      createAttempt(db, userId, { mode: "cat" });
      expect.unreachable("CAT fresh seharusnya gagal");
    } catch (e) {
      expect(e).toBeInstanceOf(ServiceError);
      const err = e as ServiceError;
      expect(err.code).toBe("INSUFFICIENT_FRESH_BANK");
      const details = err.details as { deficit: Record<string, number> };
      expect(details.deficit.TWK).toBe(30);
      expect(details.deficit.TKP).toBe(45);
      expect(details.deficit.TIU).toBe(6);
    }
  });
});

describe("alur latihan C01/C03 + skor", () => {
  it("practice: buat, simpan (idempoten), cek mengunci, submit menghitung skor", () => {
    const { attemptId } = createAttempt(db, userId, { mode: "practice", topicId: "tiu.perbandingan", count: 5 });
    const meta = attemptMeta(db, userId, attemptId);
    expect(meta.navigator.length).toBe(5);
    const item0 = getItem(db, userId, attemptId, 0);
    // Kunci tidak boleh bocor sebelum cek.
    expect((item0 as { correctOptionId?: string }).correctOptionId).toBeUndefined();
    const save = saveResponse(db, userId, attemptId, 0, { optionId: "a", expectedRevision: 0, requestId: "it-req-1" });
    expect(save.revision).toBe(1);
    const dup = saveResponse(db, userId, attemptId, 0, { optionId: "a", expectedRevision: 0, requestId: "it-req-1" });
    expect(dup.duplicate).toBe(true);
    const check = checkPractice(db, userId, attemptId, 0);
    expect([0, 5]).toContain(check.earnedPoints);
    const after = getItem(db, userId, attemptId, 0) as { correctOptionId?: string };
    expect(after.correctOptionId).toBeTruthy();
    expect(() =>
      saveResponse(db, userId, attemptId, 0, { optionId: "b", expectedRevision: 1, requestId: "it-req-2" }),
    ).toThrowError(/dikunci/);
    const { result } = finalizeAttempt(db, userId, attemptId);
    expect(result.total).toBeGreaterThanOrEqual(0);
    expect(result.total).toBeLessThanOrEqual(25);
    // Submit kedua idempoten.
    const again = finalizeAttempt(db, userId, attemptId);
    expect(again.alreadySubmitted).toBe(true);
    expect(again.result.total).toBe(result.total);
  });

  it("diagnostik 110 soal dari bank belajar terbentuk dan nonstandard=false", () => {
    const { attemptId, count } = createAttempt(db, userId, { mode: "diagnostic" });
    expect(count).toBe(110);
    const meta = attemptMeta(db, userId, attemptId);
    const perSection = meta.navigator.reduce<Record<string, number>>((acc, n) => ((acc[n.section] = (acc[n.section] ?? 0) + 1), acc), {});
    expect(perSection).toEqual({ TWK: 30, TIU: 35, TKP: 45 });
    const item = getItem(db, userId, attemptId, 0);
    expect((item as { correctOptionId?: string }).correctOptionId).toBeUndefined();
    // Jawab semua kosong lalu submit: skor 0 (S02 di tingkat layanan).
    const { result } = finalizeAttempt(db, userId, attemptId);
    expect(result.total).toBe(0);
    expect(result.blank).toBe(110);
  });
});

describe("tutor offline A01", () => {
  it("tanpa LLM: fallback mengembalikan pembahasan/materi terverifikasi", async () => {
    const res = await askTutor(db, userId, { mode: "concept", message: "Jelaskan aturan ambang batas SKD 2026", topicId: null, questionId: null });
    expect(res.source).toBe("local");
    expect(res.answer.length).toBeGreaterThan(20);
  });
});

describe("import idempoten D07", () => {
  it("commit ulang berkas yang sama tidak menggandakan soal", () => {
    const text = fs.readFileSync("data/fixtures/questions.jsonl", "utf8");
    const p1 = previewImport(db, userId, text);
    const c1 = commitImport(db, p1.runId);
    expect(c1.inserted).toBe(2);
    const p2 = previewImport(db, userId, text);
    const c2 = commitImport(db, p2.runId);
    expect(c2.inserted).toBe(0);
    expect(c2.skippedExisting).toBe(2);
  });
});
