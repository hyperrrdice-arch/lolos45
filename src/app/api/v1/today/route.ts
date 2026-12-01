import { NextResponse } from "next/server";
import { getDb } from "@/server/db/db";
import { requireUser, isResponse } from "@/server/api";
import { getOrCreatePlan, getProfile } from "@/server/services/plans";
import { topicStats, readiness } from "@/server/services/stats";
import { localDateString, programDay } from "@/domain/learning/dates";

export async function GET(req: Request) {
  const user = await requireUser();
  if (isResponse(user)) return user;
  const d = getDb();
  const url = new URL(req.url);
  const date = url.searchParams.get("date") ?? localDateString();
  const profile = getProfile(d, user.id);
  if (!profile) return NextResponse.json({ profile: null, plan: null });
  const plan = getOrCreatePlan(d, user.id, date);
  const due = d.prepare("SELECT COUNT(*) as n FROM review_queue WHERE user_id=? AND due_date<=?").get(user.id, date) as { n: number };
  const lastCat = d
    .prepare("SELECT score_snapshot_json, started_at FROM attempts WHERE user_id=? AND mode IN ('cat','diagnostic') AND score_snapshot_json IS NOT NULL ORDER BY started_at DESC LIMIT 1")
    .get(user.id) as { score_snapshot_json: string; started_at: string } | undefined;
  const stats = topicStats(d, user.id);
  return NextResponse.json({
    date,
    day: programDay(profile.start_date, date),
    profile: {
      startDate: profile.start_date,
      examDate: profile.exam_date,
      dailyMinutes: profile.daily_minutes,
      targetTotal: profile.target_total,
      targetSection: JSON.parse(profile.target_section_json),
      thresholdKind: profile.threshold_kind,
    },
    plan,
    dueCount: due.n,
    lastCat: lastCat ? { score: JSON.parse(lastCat.score_snapshot_json), at: lastCat.started_at } : null,
    readiness: readiness(d, user.id),
    weakest: stats.slice(0, 3).map((s) => ({ topicId: s.topicId, label: s.label, mastery: s.mastery })),
  });
}
