import { NextResponse } from "next/server";
import { getDb } from "@/server/db/db";
import { requireUser, isResponse } from "@/server/api";
import { topicStats } from "@/server/services/stats";
import { TOPICS } from "@/domain/exam/taxonomy";

export async function GET() {
  const user = await requireUser();
  if (isResponse(user)) return user;
  const d = getDb();
  const stats = new Map(topicStats(d, user.id).map((s) => [s.topicId, s]));
  const counts = d
    .prepare(
      `SELECT r.topic_id, COUNT(*) as n FROM questions q
       JOIN question_revisions r ON r.question_id=q.id AND r.revision=q.current_revision
       JOIN question_families f ON f.id=q.family_id
       WHERE q.status='approved' AND f.split='learning' GROUP BY r.topic_id`,
    )
    .all() as { topic_id: string; n: number }[];
  const countMap = new Map(counts.map((c) => [c.topic_id, c.n]));
  return NextResponse.json({
    topics: TOPICS.map((t) => ({
      id: t.id,
      section: t.section,
      label: t.label,
      officialScope: t.officialScope,
      approvedCount: countMap.get(t.id) ?? 0,
      mastery: stats.get(t.id)?.mastery ?? null,
      overdueCount: stats.get(t.id)?.overdueCount ?? 0,
      lastTested: stats.get(t.id)?.lastTested ?? null,
      priority: stats.get(t.id)?.priority ?? 0,
    })),
  });
}
