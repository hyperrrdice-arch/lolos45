import { NextResponse } from "next/server";
import { getDb } from "@/server/db/db";
import { requireUser, isResponse } from "@/server/api";
import { localDateString } from "@/domain/learning/dates";

export async function GET() {
  const user = await requireUser();
  if (isResponse(user)) return user;
  const today = localDateString();
  const rows = getDb()
    .prepare(
      `SELECT q.question_id, q.step, q.due_date, r.topic_id, r.section, r.stem
       FROM review_queue q JOIN question_revisions r ON r.question_id=q.question_id AND r.revision=1
       WHERE q.user_id=? AND q.due_date<=? ORDER BY q.due_date ASC`,
    )
    .all(user.id, today) as { question_id: string; step: number; due_date: string; topic_id: string; section: string; stem: string }[];
  const overdue = rows.filter((r) => r.due_date < today).length;
  return NextResponse.json({ due: rows, dueCount: rows.length, overdueCount: overdue });
}
