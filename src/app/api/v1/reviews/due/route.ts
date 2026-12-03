import { NextResponse } from "next/server";
import { getDb } from "@/server/db/db";
import { requireUser, isResponse } from "@/server/api";
import { localDateString } from "@/domain/learning/dates";
import { dueReviewSelection } from "@/server/services/attempts";

export async function GET() {
  const user = await requireUser();
  if (isResponse(user)) return user;
  const d = getDb();
  const today = localDateString();
  // Brief v1.1 F3: seleksi yang sama dengan pembuatan sesi review (attempts.ts).
  const selection = dueReviewSelection(d, user.id, today);
  const due = selection.questionIds.map((qid) => {
    const row = d
      .prepare(
        `SELECT q.id as question_id, r.topic_id, r.section, r.stem, rq.step, rq.due_date
         FROM questions q
         JOIN question_revisions r ON r.question_id=q.id AND r.revision=q.current_revision
         JOIN review_queue rq ON rq.question_id=q.id AND rq.user_id=?
         WHERE q.id=?`,
      )
      .get(user.id, qid) as { question_id: string; topic_id: string; section: string; stem: string; step: number; due_date: string };
    return row;
  });
  return NextResponse.json({ due, dueCount: selection.total, overdueCount: selection.overdue });
}
