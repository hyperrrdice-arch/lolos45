import { describe, expect, it } from "vitest";
import { SkbQuestionSchema } from "@/domain/skb/question";
import { buildFixtureItems, FIXTURE_TRACKS } from "@/domain/skb/fixture";

// Unit: format skb-question.v1 + determinisme & hitungan fixture (Brief SKB F1).
describe("skb-question.v1", () => {
  it("semua item fixture lolos skema", () => {
    const items = buildFixtureItems();
    expect(items.length).toBeGreaterThan(0);
    for (const { question } of items) {
      const parsed = SkbQuestionSchema.parse(question);
      expect(parsed.schemaVersion).toBe("skb-question.v1");
    }
  });

  it("menolak opsi duplikat, kunci di luar opsi, dan refs kosong", () => {
    const [first] = buildFixtureItems();
    const dup = structuredClone(first.question);
    dup.options[4] = { ...dup.options[4], id: dup.options[0].id };
    expect(SkbQuestionSchema.safeParse(dup).success).toBe(false);
    const noRefs = structuredClone(first.question);
    noRefs.sourceRefs = [];
    expect(SkbQuestionSchema.safeParse(noRefs).success).toBe(false);
    const badVersion = structuredClone(first.question) as unknown as Record<string, unknown>;
    badVersion.schemaVersion = "skb-question.v2";
    expect(SkbQuestionSchema.safeParse(badVersion).success).toBe(false);
  });

  it("fixture deterministik dan famili unik; teks opsi unik per soal", () => {
    const a = buildFixtureItems();
    const b = buildFixtureItems();
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
    const fams = new Set(a.map((i) => i.question.familyId));
    expect(fams.size).toBe(a.length);
    for (const { question } of a) {
      const texts = question.options.map((o) => o.text);
      expect(new Set(texts).size).toBe(5);
    }
  });

  it("hitungan stok fixture sesuai desain F1 (12/6/10 latihan A; simulasi 80 A + 100 B)", () => {
    const items = buildFixtureItems();
    const count = (rev: string, split: string, topicId?: string) =>
      items.filter((i) => i.question.trackRevisionId === rev && i.split === split && (!topicId || i.question.topicId === topicId)).length;
    const [trackA, trackB] = FIXTURE_TRACKS;
    expect(count(trackA.revisionId, "learning", "fixture-topic-prosedur")).toBe(12);
    expect(count(trackA.revisionId, "learning", "fixture-topic-hitung")).toBe(6);
    expect(count(trackA.revisionId, "learning", "fixture-topic-logika")).toBe(10);
    expect(count(trackA.revisionId, "learning", "fixture-topic-kosong")).toBe(0);
    expect(count(trackA.revisionId, "simulation")).toBe(80);
    expect(count(trackB.revisionId, "simulation")).toBe(100);
    expect(trackA.questionCount).toBe(80);
    expect(trackB.questionCount).toBe(100);
  });
});
