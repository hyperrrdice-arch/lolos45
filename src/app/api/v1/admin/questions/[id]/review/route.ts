import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/server/db/db";
import { requireUser, isResponse, guardMutation, handleError, jsonError } from "@/server/api";
import { loadQuestion } from "@/server/services/questions";
import { newId } from "@/server/auth/password";

export async function GET() {
  const user = await requireUser();
  if (isResponse(user)) return user;
  if (!user.isAdmin) return jsonError(403, "FORBIDDEN", "Hanya admin");
  const d = getDb();
  const rows = d
    .prepare(
      `SELECT q.id, q.status, r.section, r.topic_id, r.stem, r.review_method FROM questions q
       JOIN question_revisions r ON r.question_id=q.id AND r.revision=q.current_revision
       WHERE q.status IN ('draft','needs_review','quarantined') ORDER BY q.id LIMIT 200`,
    )
    .all();
  return NextResponse.json({ questions: rows });
}

const Patch = z
  .object({
    verdict: z.enum(["approve", "quarantine", "reject"]),
    reviewMethod: z.enum(["human", "ai_assisted", "deterministic_solver"]),
    evidence: z.string().max(2000).optional(),
  })
  .strict();

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const csrf = guardMutation(req);
  if (csrf) return csrf;
  const user = await requireUser();
  if (isResponse(user)) return user;
  if (!user.isAdmin) return jsonError(403, "FORBIDDEN", "Hanya admin");
  try {
    const { id } = await params;
    const body = Patch.parse(await req.json());
    const d = getDb();
    const q = loadQuestion(d, id);
    if (!q) return jsonError(404, "NOT_FOUND", "Soal tidak ditemukan");
    const status = body.verdict === "approve" ? "approved" : body.verdict === "quarantine" ? "quarantined" : "rejected";
    d.transaction(() => {
      d.prepare("UPDATE questions SET status=? WHERE id=?").run(status, id);
      d.prepare("UPDATE question_revisions SET review_method=?, review_status=? WHERE question_id=? AND revision=?").run(
        body.reviewMethod, status, id, q.revision,
      );
      d.prepare("INSERT INTO reviews(id, question_id, revision, reviewer_type, verdict, evidence, created_at) VALUES (?,?,?,?,?,?,?)").run(
        newId("rev_"), id, q.revision, body.reviewMethod === "human" ? "human" : "ai", status, body.evidence ?? null, new Date().toISOString(),
      );
      if (status === "approved") {
        d.prepare("UPDATE question_reports SET status='resolved', resolution='approved_after_review' WHERE question_id=? AND status='open'").run(id);
      }
    })();
    return NextResponse.json({ ok: true, status });
  } catch (e) {
    return handleError(e);
  }
}
