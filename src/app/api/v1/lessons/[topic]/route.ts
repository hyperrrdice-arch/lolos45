import { NextResponse } from "next/server";
import { getDb } from "@/server/db/db";
import { requireUser, isResponse, jsonError } from "@/server/api";

export async function GET(_req: Request, { params }: { params: Promise<{ topic: string }> }) {
  const user = await requireUser();
  if (isResponse(user)) return user;
  const { topic } = await params;
  const row = getDb()
    .prepare("SELECT * FROM lessons WHERE topic_id=? AND status='approved' ORDER BY version DESC LIMIT 1")
    .get(topic) as { id: string; title: string; body_md: string; source_refs_json: string; reviewed_at: string | null } | undefined;
  if (!row) return jsonError(404, "NOT_FOUND", "Pelajaran untuk topik ini belum tersedia");
  const drills = getDb()
    .prepare(
      `SELECT COUNT(*) as n FROM questions q JOIN question_revisions r ON r.question_id=q.id AND r.revision=q.current_revision
       JOIN question_families f ON f.id=q.family_id WHERE q.status='approved' AND f.split='learning' AND r.topic_id=?`,
    )
    .get(topic) as { n: number };
  return NextResponse.json({
    lesson: { id: row.id, title: row.title, bodyMd: row.body_md, sourceRefs: JSON.parse(row.source_refs_json), reviewedAt: row.reviewed_at },
    drillCount: drills.n,
  });
}
