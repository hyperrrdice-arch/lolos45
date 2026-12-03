import { z } from "zod";

// Format bank usulan Brief Upgrade SKB: skb-question.v1.
// Zod memeriksa ID, revisi, famili, versi target, topik/indikator, tipe opsi
// tunggal, opsi ber-ID unik, kunci yang terdapat pada opsi, pembahasan,
// rasional, kesulitan editorial, dan rujukan. Hak & status review TIDAK
// berasal dari berkas — keduanya ditetapkan registry/server.
export const SkbOptionIdSchema = z.enum(["a", "b", "c", "d", "e"]);

export const SkbQuestionSchema = z
  .object({
    schemaVersion: z.literal("skb-question.v1"),
    id: z.string().min(1).max(120),
    revision: z.number().int().min(1),
    familyId: z.string().min(1).max(120),
    trackRevisionId: z.string().min(1).max(120),
    topicId: z.string().min(1).max(120),
    indicatorId: z.string().min(1).max(120),
    kind: z.literal("single_choice"),
    stem: z.string().min(1).max(4000),
    options: z
      .array(z.object({ id: SkbOptionIdSchema, text: z.string().min(1).max(1000) }).strict())
      .length(5),
    answerOptionId: SkbOptionIdSchema,
    optionOrder: z.enum(["shuffle", "numeric", "keep"]),
    rationales: z.record(z.string(), z.string()),
    explanation: z.string().min(1).max(4000),
    difficulty: z.enum(["easy", "medium", "hard"]),
    sourceRefs: z.array(z.object({ id: z.string().min(1), locator: z.string().min(1) }).strict()).min(1),
    origin: z.enum(["fixture", "original", "licensed_import"]),
  })
  .strict()
  .superRefine((q, ctx) => {
    const ids = q.options.map((o) => o.id);
    if (new Set(ids).size !== ids.length) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["options"], message: "ID opsi harus unik" });
    }
    if (!ids.includes(q.answerOptionId)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["answerOptionId"], message: "Kunci harus salah satu opsi" });
    }
  });

export type SkbQuestion = z.infer<typeof SkbQuestionSchema>;
export type SkbOptionId = z.infer<typeof SkbOptionIdSchema>;
