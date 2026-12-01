import { NextResponse } from "next/server";
import { getDb } from "@/server/db/db";
import { requireUser, isResponse, jsonError } from "@/server/api";

export async function GET(req: Request) {
  const user = await requireUser();
  if (isResponse(user)) return user;
  if (!user.isAdmin) return jsonError(403, "FORBIDDEN", "Hanya admin");
  const url = new URL(req.url);
  const status = url.searchParams.get("status") ?? "needs_review";
  const rows = getDb()
    .prepare(
      `SELECT q.id, q.status, r.section, r.topic_id, r.stem, r.explanation, r.correct_option_id, r.review_method, f.split
       FROM questions q
       JOIN question_revisions r ON r.question_id=q.id AND r.revision=q.current_revision
       JOIN question_families f ON f.id=q.family_id
       WHERE q.status=? ORDER BY r.section, r.topic_id, q.id LIMIT 300`,
    )
    .all(status);
  return NextResponse.json({ questions: rows });
}
