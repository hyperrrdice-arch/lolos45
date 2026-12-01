import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/server/db/db";
import { requireUser, isResponse, guardMutation, handleError, jsonError } from "@/server/api";
import { newId } from "@/server/auth/password";

const Body = z
  .object({
    attemptId: z.string(),
    position: z.number().int().min(0),
    reason: z.enum(["concept", "calculation", "carelessness", "time", "guessed", "rubric_disagreement", "other"]),
    note: z.string().max(1000).optional(),
  })
  .strict();

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const csrf = guardMutation(req);
  if (csrf) return csrf;
  const user = await requireUser();
  if (isResponse(user)) return user;
  try {
    const { id } = await params;
    const body = Body.parse(await req.json());
    const d = getDb();
    if (id === "new") {
      const entryId = newId("mis_");
      d.prepare("INSERT INTO mistake_entries(id, user_id, attempt_id, position, reason, note, created_at) VALUES (?,?,?,?,?,?,?)").run(
        entryId, user.id, body.attemptId, body.position, body.reason, body.note ?? null, new Date().toISOString(),
      );
      return NextResponse.json({ id: entryId }, { status: 201 });
    }
    const row = d.prepare("SELECT id FROM mistake_entries WHERE id=? AND user_id=?").get(id, user.id);
    if (!row) return jsonError(404, "NOT_FOUND", "Catatan kesalahan tidak ditemukan");
    d.prepare("UPDATE mistake_entries SET reason=?, note=? WHERE id=?").run(body.reason, body.note ?? null, id);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return handleError(e);
  }
}

export async function GET() {
  const user = await requireUser();
  if (isResponse(user)) return user;
  const rows = getDb()
    .prepare("SELECT * FROM mistake_entries WHERE user_id=? ORDER BY created_at DESC LIMIT 100")
    .all(user.id);
  return NextResponse.json({ mistakes: rows });
}
