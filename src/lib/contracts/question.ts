import { z } from "zod";
import { TOPIC_IDS } from "@/domain/exam/taxonomy";

// Skema kanonis question.v1 (PRD §5.4).
export const OptionSchema = z.object({
  id: z.enum(["a", "b", "c", "d", "e"]),
  text: z.string().min(1),
});

export const QuestionSchema = z
  .object({
    schemaVersion: z.literal(1),
    id: z.string().min(3),
    revision: z.number().int().min(1),
    section: z.enum(["TWK", "TIU", "TKP"]),
    topicId: z.string(),
    tags: z.array(z.string()).default([]),
    difficulty: z.union([z.literal(1), z.literal(2), z.literal(3)]),
    estimatedSeconds: z.number().int().min(10).max(600),
    stem: z.string().min(5),
    options: z.array(OptionSchema).length(5),
    correctOptionId: z.enum(["a", "b", "c", "d", "e"]).nullable(),
    optionScores: z.record(z.enum(["a", "b", "c", "d", "e"]), z.number().int().min(1).max(5)).nullable(),
    explanation: z.string().min(5),
    optionRationales: z.record(z.string(), z.string()),
    media: z.array(z.object({ id: z.string(), alt: z.string() })).default([]),
    sourceRefs: z.array(z.object({ sourceId: z.string(), locator: z.string() })).min(1),
    familyId: z.string().min(1),
    split: z.enum(["learning", "holdout"]),
    status: z.enum(["draft", "needs_review", "approved", "quarantined", "rejected"]),
    reviewMethod: z.enum(["unreviewed", "human", "ai_assisted", "deterministic_solver"]),
    ruleVersion: z.string(),
  })
  .strict();

export type Question = z.infer<typeof QuestionSchema>;

export interface ValidationIssue {
  code: string;
  message: string;
  severity: "error" | "warning";
}

/** Gate struktural + substantif dasar (PRD §5.4). Mengembalikan daftar isu; kosong = lolos. */
export function validateQuestion(q: unknown): { ok: boolean; issues: ValidationIssue[]; value?: Question } {
  const parsed = QuestionSchema.safeParse(q);
  if (!parsed.success) {
    return {
      ok: false,
      issues: parsed.error.issues.map((i) => ({ code: "SCHEMA", message: `${i.path.join(".")}: ${i.message}`, severity: "error" as const })),
    };
  }
  const v = parsed.data;
  const issues: ValidationIssue[] = [];
  const err = (code: string, message: string) => issues.push({ code, message, severity: "error" });

  if (!TOPIC_IDS.includes(v.topicId)) err("TOPIC_UNKNOWN", `topicId tidak dikenal: ${v.topicId}`);
  const topicSection = v.topicId.split(".")[0].toUpperCase();
  const expectedSection = v.topicId.startsWith("twk") ? "TWK" : v.topicId.startsWith("tiu") ? "TIU" : v.topicId.startsWith("tkp") ? "TKP" : null;
  if (expectedSection && expectedSection !== v.section) err("SECTION_MISMATCH", `section ${v.section} != topik ${v.topicId}`);
  void topicSection;

  const ids = v.options.map((o) => o.id);
  if (new Set(ids).size !== 5) err("OPTION_IDS", "ID opsi harus unik a-e");
  const texts = v.options.map((o) => o.text.trim().toLowerCase());
  if (new Set(texts).size !== 5) err("OPTION_DUP_TEXT", "Teks opsi harus berbeda semua");

  if (v.section === "TKP") {
    if (v.correctOptionId !== null) err("TKP_KEY", "TKP tidak boleh punya correctOptionId");
    if (!v.optionScores) err("TKP_SCORES_MISSING", "TKP wajib optionScores");
    else {
      const vals = ["a", "b", "c", "d", "e"].map((k) => v.optionScores![k as "a"]);
      if (vals.some((x) => typeof x !== "number")) err("TKP_SCORES_MISSING", "TKP optionScores harus lengkap a-e");
      else if ([...vals].sort().join(",") !== "1,2,3,4,5")
        err("TKP_SCORES_NOT_PERMUTATION", "Bobot TKP harus permutasi 1..5 (kebijakan rubrik latihan internal)");
    }
  } else {
    if (!v.correctOptionId) err("KEY_MISSING", "TWK/TIU wajib tepat satu correctOptionId");
    if (v.optionScores !== null) err("SCORES_UNEXPECTED", "TWK/TIU optionScores harus null");
  }
  for (const o of v.options) {
    if (!v.optionRationales[o.id] || v.optionRationales[o.id].trim().length < 3)
      err("RATIONALE_MISSING", `Rationale opsi ${o.id} kosong`);
  }
  if (/https?:\/\//.test(v.stem)) err("EXTERNAL_URL", "Stem tidak boleh memuat URL eksternal");
  if (v.status === "approved" && v.reviewMethod === "unreviewed")
    err("APPROVED_UNREVIEWED", "Soal approved wajib punya metode review");
  return { ok: issues.filter((i) => i.severity === "error").length === 0, issues, value: v };
}
