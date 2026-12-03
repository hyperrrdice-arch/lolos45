import { beforeAll, describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import type Database from "better-sqlite3";
import { createDb } from "@/server/db/db";
import { hashPassword, newId } from "@/server/auth/password";
import { createAttempt, finalizeAttempt, saveResponse } from "@/server/services/attempts";
import { freshCatAvailability } from "@/server/services/availability";
import { readiness } from "@/server/services/stats";
import { previewImport, commitImport, insertQuestion } from "@/server/services/importer";
import type { Question } from "@/lib/contracts/question";
import { TOPICS } from "@/domain/exam/taxonomy";

// Brief v1.1 F4 — mekanisme paket privat (QA-09): tiga paket sintetis utuh
// harus menyalakan metrik kesiapan; paket tidak bocor ke pool belajar.
let db: Database.Database;
let userId: string;

const TWK_TOPICS = TOPICS.filter((t) => t.section === "TWK").map((t) => t.id);
const TIU_TOPICS = TOPICS.filter((t) => t.section === "TIU").map((t) => t.id);
const TKP_TOPICS = TOPICS.filter((t) => t.section === "TKP").map((t) => t.id);

function synthItem(pkg: string, section: "TWK" | "TIU" | "TKP", n: number): Question {
  const topics = section === "TWK" ? TWK_TOPICS : section === "TIU" ? TIU_TOPICS : TKP_TOPICS;
  const topicId = topics[n % topics.length];
  const base = {
    schemaVersion: 1,
    id: `${pkg}-${section.toLowerCase()}-${String(n).padStart(3, "0")}`,
    revision: 1,
    section,
    topicId,
    tags: [`pkg:${pkg}`, "private-assessment"],
    difficulty: 2,
    estimatedSeconds: 60,
    stem: `Soal sintetis ${pkg} ${section} nomor ${n} untuk uji mekanisme paket.`,
    options: ["a", "b", "c", "d", "e"].map((id) => ({ id: id as "a", text: `Pilihan ${id.toUpperCase()} soal ${n}` })),
    explanation: "Penjelasan sintetis untuk uji mekanisme.",
    media: [],
    sourceRefs: [{ sourceId: "lolos45-private-synthetic", locator: `${pkg} #${n}` }],
    familyId: `${pkg}-fam-${section.toLowerCase()}-${String(n).padStart(3, "0")}`,
    split: "holdout" as const,
    status: "approved" as const,
    reviewMethod: "ai_assisted" as const,
    ruleVersion: "skd-2026-674",
  };
  if (section === "TKP") {
    return { ...base, correctOptionId: null, optionScores: { a: 5, b: 4, c: 3, d: 2, e: 1 }, optionRationales: { a: "Terbaik.", b: "Baik.", c: "Cukup.", d: "Kurang.", e: "Buruk." } } as Question;
  }
  return { ...base, correctOptionId: "b" as const, optionScores: null, optionRationales: { a: "Kurang tepat.", b: "Benar.", c: "Kurang tepat.", d: "Kurang tepat.", e: "Kurang tepat." } } as Question;
}

function insertPackage(pkg: string) {
  for (let i = 1; i <= 30; i++) insertQuestion(db, synthItem(pkg, "TWK", i));
  for (let i = 1; i <= 35; i++) insertQuestion(db, synthItem(pkg, "TIU", i));
  for (let i = 1; i <= 45; i++) insertQuestion(db, synthItem(pkg, "TKP", i));
}

function attemptPackages(attemptId: string): (string | null)[] {
  const rows = db
    .prepare(
      `SELECT DISTINCT f.package_id FROM attempt_items ai JOIN question_families f ON f.id=ai.family_id WHERE ai.attempt_id=?`,
    )
    .all(attemptId) as { package_id: string | null }[];
  return rows.map((r) => r.package_id);
}

beforeAll(() => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "lolos45-f4-"));
  db = createDb(path.join(dir, "test.sqlite"));
  userId = newId("usr_");
  db.prepare("INSERT INTO users(id, login, password_hash, is_admin, created_at) VALUES (?,?,?,?,?)").run(
    userId, "f4tester", hashPassword("password-12345"), 0, new Date().toISOString(),
  );
  for (const t of TOPICS) {
    db.prepare("INSERT OR REPLACE INTO topics(id, section, label, active, rule_version) VALUES (?,?,?,1,'skd-2026-674')").run(t.id, t.section, t.label);
  }
  for (const file of ["data/approved/modul-questions.jsonl", "data/approved/generated-tiu.jsonl", "data/approved/jalurasn-questions.jsonl"]) {
    const preview = previewImport(db, userId, fs.readFileSync(file, "utf8"));
    expect(preview.invalid).toBe(0);
    commitImport(db, preview.runId);
  }
  insertPackage("pkg-synthetic-1");
  insertPackage("pkg-synthetic-2");
  insertPackage("pkg-synthetic-3");
}, 120_000);

describe("QA-09 tiga paket privat menyalakan kesiapan", () => {
  it("ketersediaan: 3 paket utuh + 1 paket pool publik", () => {
    const avail = freshCatAvailability(db, userId);
    expect(avail.completePackages).toBe(3);
    expect(avail.packages).toBe(4);
  });

  it("tiga CAT memakai tiga paket berbeda; kesiapan menjadi terukur; CAT keempat dari pool publik", () => {
    const used: (string | null)[] = [];
    for (let k = 0; k < 3; k++) {
      const { attemptId, count } = createAttempt(db, userId, { mode: "cat" });
      expect(count).toBe(110);
      const pkgs = attemptPackages(attemptId);
      expect(pkgs.length).toBe(1);
      expect(pkgs[0]).toMatch(/^pkg-synthetic-/);
      used.push(pkgs[0]);
      saveResponse(db, userId, attemptId, 0, { optionId: "a", expectedRevision: 0, requestId: `f4-save-${k}` });
      finalizeAttempt(db, userId, attemptId);
    }
    expect(new Set(used).size).toBe(3);
    const r = readiness(db, userId);
    expect(r.status).toBe("measured");
    expect(r.sample).toBe(3);

    const fourth = createAttempt(db, userId, { mode: "cat" });
    expect(attemptPackages(fourth.attemptId)).toEqual([null]);
    finalizeAttempt(db, userId, fourth.attemptId);
  });

  it("paket privat tidak pernah masuk pool latihan", () => {
    const { attemptId } = createAttempt(db, userId, { mode: "practice", topicId: "twk.nasionalisme", count: 50 });
    const pkgs = attemptPackages(attemptId);
    expect(pkgs).toEqual([null]);
  });
});
