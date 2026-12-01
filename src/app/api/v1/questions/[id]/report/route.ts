import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/server/db/db";
import { requireUser, isResponse, guardMutation, handleError } from "@/server/api";
import { newId } from "@/server/auth/password";

const Body = z.object({ reason: z.string().min(3).max(500), note: z.string().max(1000).optional() }).strict();

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const csrf = guardMutation(req);
  if (csrf) return csrf;
  const user = await requireUser();
  if (isResponse(user)) return user;
  try {
    const { id } = await params;
    const body = Body.parse(await req.json());
    const d = getDb();
    const q = d.prepare("SELECT current_revision FROM questions WHERE id=?").get(id) as { current_revision: number } | undefined;
    if (!q) return NextResponse.json({ error: { code: "NOT_FOUND", message: "Soal tidak ditemukan" } }, { status: 404 });
    const repId = newId("rep_");
    d.prepare("INSERT INTO question_reports(id, user_id, question_id, revision, reason, status, created_at) VALUES (?,?,?,?, 'open', ?)").run(
      repId, user.id, id, q.current_revision, body.note ? `${body.reason} — ${body.note}` : body.reason, new Date().toISOString(),
    );
    // Soal yang dilaporkan dikeluarkan dari seleksi berikutnya sampai ditinjau admin (PRD §3 journey 5).
    d.prepare("UPDATE questions SET status='quarantined' WHERE id=? AND status='approved'").run(id);
    return NextResponse.json({ id: repId, quarantined: true }, { status: 201 });
  } catch (e) {
    return handleError(e);
  }
}
