import { describe, expect, it } from "vitest";
import { computeMastery, topicPriority } from "@/domain/learning/mastery";
import { advanceReview, initialReview } from "@/domain/review/schedule";
import { generateDayPlan } from "@/domain/learning/planner";
import { validateQuestion } from "@/lib/contracts/question";
import { checkDuplicate, exactHash } from "@/domain/content/dedup";
import type { Question } from "@/lib/contracts/question";

describe("mastery L01-L04", () => {
  it("L01: tanpa bukti -> Belum diukur, m null (bukan 50%)", () => {
    const m = computeMastery([]);
    expect(m.m).toBeNull();
    expect(m.label).toBe("Belum diukur");
  });
  it("L02: topik lemah + overdue berprioritas lebih tinggi dari topik kuat", () => {
    const weak = computeMastery(Array.from({ length: 10 }, () => ({ fraction: 0, ageDays: 0 })));
    const strong = computeMastery(Array.from({ length: 10 }, () => ({ fraction: 1, ageDays: 0 })));
    const pWeak = topicPriority({ mastery: weak, overdueCount: 5, medianSeconds: null, targetSeconds: 45 });
    const pStrong = topicPriority({ mastery: strong, overdueCount: 0, medianSeconds: null, targetSeconds: 45 });
    expect(pWeak).toBeGreaterThan(pStrong);
  });
  it("L04: TKP skor 4 = fraction 0.8 dan review dibatasi maks 3 hari", () => {
    const next = advanceReview({ step: 3, dueDate: "2026-12-01" }, "2026-12-01", { tkpScore: 4 }, true);
    expect(next.step).toBe(3);
    expect(next.dueDate).toBe("2026-12-04");
  });
  it("mastery TKP memakai fraction earned/5", () => {
    const m = computeMastery([{ fraction: 4 / 5, ageDays: 0 }]);
    expect(m.n).toBe(1);
    expect(m.label).toBe("Data terbatas");
  });
});

describe("review schedule L06", () => {
  it("benar pada review terjadwal menaikkan step; salah mereset ke besok", () => {
    const s = { step: 0, dueDate: "2026-12-02" };
    expect(advanceReview(s, "2026-12-02", { correct: true }, true)).toEqual({ step: 1, dueDate: "2026-12-05" });
    expect(advanceReview(s, "2026-12-02", { correct: false }, true)).toEqual({ step: 0, dueDate: "2026-12-03" });
  });
  it("pengulangan ad hoc lebih awal tidak menaikkan step dan tidak mengubah jadwal", () => {
    const s = { step: 1, dueDate: "2026-12-05" };
    const r = advanceReview(s, "2026-12-03", { correct: true }, false);
    expect(r).toEqual(s);
  });
  it("initial: jawaban pertama jatuh tempo besok", () => {
    expect(initialReview("2026-12-01", { correct: true }).dueDate).toBe("2026-12-02");
  });
});

describe("planner L02/L05/L07", () => {
  const priorities = [
    { topicId: "twk.integritas", priority: 0.9, reasonCodes: ["LOW_MASTERY" as const] },
    { topicId: "tiu.hitung", priority: 0.8, reasonCodes: ["LOW_MASTERY" as const] },
    { topicId: "tkp.pelayanan", priority: 0.7, reasonCodes: ["DUE_REVIEW" as const] },
  ];
  it("hari normal: total menit tidak melebihi anggaran", () => {
    const tasks = generateDayPlan({ startDate: "2026-12-01", today: "2026-12-03", dailyMinutes: 90, priorities, hasFreshCatAvailable: false });
    const total = tasks.reduce((s, t) => s + t.estimatedMinutes, 0);
    expect(total).toBeLessThanOrEqual(90);
    expect(tasks.length).toBeGreaterThan(0);
  });
  it("hari 1 = diagnostik + analisis", () => {
    const tasks = generateDayPlan({ startDate: "2026-12-01", today: "2026-12-01", dailyMinutes: 150, priorities, hasFreshCatAvailable: false });
    expect(tasks[0].kind).toBe("diagnostic");
  });
  it("hari CAT tanpa bank fresh tidak diberi label CAT standar", () => {
    const tasks = generateDayPlan({ startDate: "2026-12-01", today: "2026-12-07", dailyMinutes: 150, priorities, hasFreshCatAvailable: false });
    expect(tasks.some((t) => t.kind === "cat")).toBe(false);
  });
  it("hari 44-45 ringan (<=90 menit)", () => {
    const tasks = generateDayPlan({ startDate: "2026-12-01", today: "2027-01-13", dailyMinutes: 150, priorities, hasFreshCatAvailable: true });
    const total = tasks.reduce((s, t) => s + t.estimatedMinutes, 0);
    expect(total).toBeLessThanOrEqual(90);
  });
});

const baseQ: Question = {
  schemaVersion: 1,
  id: "tiu-ratio-0001",
  revision: 1,
  section: "TIU",
  topicId: "tiu.perbandingan",
  tags: ["ratio"],
  difficulty: 2,
  estimatedSeconds: 60,
  stem: "Rasio A:B adalah 3:5. Jika A = 18, berapa B?",
  options: [
    { id: "a", text: "24" },
    { id: "b", text: "30" },
    { id: "c", text: "27" },
    { id: "d", text: "36" },
    { id: "e", text: "45" },
  ],
  correctOptionId: "b",
  optionScores: null,
  explanation: "Faktor skala 18/3=6; B=5x6=30.",
  optionRationales: { a: "Bukan 5x6.", b: "Benar: 30.", c: "Bukan 5x6.", d: "Bukan 5x6.", e: "Bukan 5x6." },
  media: [],
  sourceRefs: [{ sourceId: "original-fixtures", locator: "ratio-0001" }],
  familyId: "ratio-template-01",
  split: "learning",
  status: "draft",
  reviewMethod: "unreviewed",
  ruleVersion: "skd-2026-674",
};

describe("validation & dedup D01-D06", () => {
  it("fixture valid lolos", () => {
    expect(validateQuestion(baseQ).ok).toBe(true);
  });
  it("D01: kunci hilang / rubrik TKP bukan permutasi -> karantina (tidak valid)", () => {
    expect(validateQuestion({ ...baseQ, correctOptionId: null }).ok).toBe(false);
    const tkpBad: Question = {
      ...baseQ,
      id: "tkp-bad-0001",
      section: "TKP",
      topicId: "tkp.pelayanan",
      correctOptionId: null,
      optionScores: { a: 5, b: 5, c: 3, d: 2, e: 1 },
    };
    expect(validateQuestion(tkpBad).ok).toBe(false);
  });
  it("D04: approved tanpa review ditolak", () => {
    expect(validateQuestion({ ...baseQ, status: "approved" }).ok).toBe(false);
  });
  it("D03: duplikat eksak terdeteksi; konflik kunci ditandai", () => {
    const idx = new Map([[exactHash(baseQ), baseQ]]);
    const dup = checkDuplicate({ ...baseQ, id: "tiu-ratio-0002" }, [baseQ], idx);
    expect(dup.exactDuplicateOf).toBe("tiu-ratio-0001");
    const conflict = checkDuplicate({ ...baseQ, id: "tiu-ratio-0003", correctOptionId: "a" }, [baseQ], idx);
    expect(conflict.conflictingAnswer).toBe(true);
  });
  it("D03b: soal figural bersimbol berbeda tidak ter-hash identik (regresi normalisasi)", () => {
    const fig1 = { stem: "↑ : ↓ = → : ...", options: [{ text: "↓" }, { text: "→" }, { text: "←" }, { text: "↗" }, { text: "↑" }] } as never;
    const fig2 = { stem: "○○ : ●● = □□□ : ...", options: [{ text: "■■■" }, { text: "□□□" }, { text: "■■" }, { text: "●●●" }, { text: "▲▲▲" }] } as never;
    expect(exactHash(fig1)).not.toBe(exactHash(fig2));
  });
  it("hash eksak tidak peka urutan opsi", () => {
    const shuffled = { ...baseQ, options: [...baseQ.options].reverse() };
    expect(exactHash(shuffled)).toBe(exactHash(baseQ));
  });
});
