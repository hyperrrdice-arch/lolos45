import { NextResponse } from "next/server";
import { getDb } from "@/server/db/db";
import { requireUser, isResponse, guardMutation, jsonError } from "@/server/api";

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const csrf = guardMutation(req);
  if (csrf) return csrf;
  const user = await requireUser();
  if (isResponse(user)) return user;
  const { id } = await params;
  const d = getDb();
  const task = d.prepare("SELECT * FROM plan_tasks WHERE id=? AND user_id=?").get(id, user.id) as { status: string } | undefined;
  if (!task) return jsonError(404, "NOT_FOUND", "Tugas tidak ditemukan");
  d.prepare("UPDATE plan_tasks SET status='done', completed_at=? WHERE id=?").run(new Date().toISOString(), id);
  return NextResponse.json({ ok: true });
}
