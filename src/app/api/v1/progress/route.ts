import { NextResponse } from "next/server";
import { getDb } from "@/server/db/db";
import { requireUser, isResponse } from "@/server/api";
import { topicStats, freshCatHistory, readiness } from "@/server/services/stats";
import { poolCounts } from "@/server/services/questions";
import { freshCatAvailability } from "@/server/services/availability";
import { TOPICS } from "@/domain/exam/taxonomy";

export async function GET() {
  const user = await requireUser();
  if (isResponse(user)) return user;
  const d = getDb();
  const stats = topicStats(d, user.id);
  const counts = poolCounts(d);
  const coveredTopics = TOPICS.filter((t) =>
    stats.find((s) => s.topicId === t.id && s.mastery.n > 0),
  ).length;
  const attempts = d
    .prepare("SELECT mode, COUNT(*) as n FROM attempts WHERE user_id=? AND status IN ('submitted','expired') GROUP BY mode")
    .all(user.id);
  return NextResponse.json({
    topics: stats,
    catHistory: freshCatHistory(d, user.id),
    readiness: readiness(d, user.id),
    coverage: { topicsPracticed: coveredTopics, topicsTotal: TOPICS.length, pool: counts, freshCat: freshCatAvailability(d, user.id) },
    attemptsByMode: attempts,
  });
}
