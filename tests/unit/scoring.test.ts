import { describe, expect, it } from "vitest";
import { scoreAttempt, scoreItem, type ScorableItem } from "@/domain/exam/scoring";
import { evaluateThreshold, PROFILE_GENERAL } from "@/domain/exam/profile";

const twk = (key: string): ScorableItem => ({ section: "TWK", correctOptionId: key, optionScores: null });
const tiu = (key: string): ScorableItem => ({ section: "TIU", correctOptionId: key, optionScores: null });
const tkp = (scores: Record<string, number>): ScorableItem => ({ section: "TKP", correctOptionId: null, optionScores: scores });
const allFive = { a: 5, b: 4, c: 3, d: 2, e: 1 };

describe("scoring S01-S09", () => {
  it("S01: 30/35 benar + TKP semua bobot 5 = 550", () => {
    const items = [
      ...Array.from({ length: 30 }, () => twk("a")),
      ...Array.from({ length: 35 }, () => tiu("b")),
      ...Array.from({ length: 45 }, () => tkp(allFive)),
    ];
    const answers = [
      ...Array.from({ length: 30 }, () => "a"),
      ...Array.from({ length: 35 }, () => "b"),
      ...Array.from({ length: 45 }, () => "a"),
    ];
    const r = scoreAttempt(items, answers);
    expect(r.bySection).toEqual({ TWK: 150, TIU: 175, TKP: 225 });
    expect(r.total).toBe(550);
  });

  it("S02: semua kosong = 0", () => {
    const items = [twk("a"), tiu("a"), tkp(allFive)];
    const r = scoreAttempt(items, [null, null, null]);
    expect(r.total).toBe(0);
    expect(r.blank).toBe(3);
  });

  it("S03: ambang umum tepat 65/80/166 memenuhi", () => {
    expect(evaluateThreshold("general", { TWK: 65, TIU: 80, TKP: 166 }).status).toBe("meets");
  });

  it("S04: total tinggi tapi satu seksi di bawah ambang = belum memenuhi", () => {
    expect(evaluateThreshold("general", { TWK: 60, TIU: 175, TKP: 225 }).status).toBe("below");
  });

  it("S05: TKP bobot 1 memberi 1; kosong 0 (bukan boolean)", () => {
    expect(scoreItem(tkp(allFive), "e")).toBe(1);
    expect(scoreItem(tkp(allFive), null)).toBe(0);
    expect(scoreItem(tkp(allFive), "a")).toBe(5);
  });

  it("S06: predikat khusus pada batas dan di bawahnya", () => {
    expect(evaluateThreshold("cumlaude_diaspora", { TWK: 100, TIU: 85, TKP: 126 }).status).toBe("meets"); // total 311
    expect(evaluateThreshold("cumlaude_diaspora", { TWK: 100, TIU: 84, TKP: 127 }).status).toBe("below");
    expect(evaluateThreshold("disability_papua", { TWK: 80, TIU: 60, TKP: 146 }).status).toBe("meets"); // total 286
    expect(evaluateThreshold("disability_papua", { TWK: 80, TIU: 59, TKP: 147 }).status).toBe("below");
  });

  it("S07: olahragawan berprestasi tidak dapat dinilai lokal", () => {
    expect(evaluateThreshold("athlete", { TWK: 150, TIU: 175, TKP: 225 }).status).toBe("unknown");
  });

  it("S08: kunci terikat ID opsi stabil, bukan huruf tampilan", () => {
    // Opsi ditampilkan teracak; jawaban memakai ID stabil "c".
    expect(scoreItem(twk("c"), "c")).toBe(5);
    expect(scoreItem(twk("c"), "a")).toBe(0);
  });

  it("profil resmi: 110 soal, 550 poin, 100 menit", () => {
    expect(PROFILE_GENERAL.totalQuestions).toBe(110);
    expect(PROFILE_GENERAL.totalMaxScore).toBe(550);
    expect(PROFILE_GENERAL.durationSeconds).toBe(6000);
    expect(PROFILE_GENERAL.durationSecondsSpecial).toBe(7800);
  });
});
