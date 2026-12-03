import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/server/db/db";
import { requireUser, isResponse, guardMutation, handleError } from "@/server/api";
import { createAttempt } from "@/server/services/attempts";

const CreateSchema = z
  .object({
    mode: z.enum(["diagnostic", "cat", "practice", "review"]),
    topicId: z.string().optional(),
    section: z.enum(["TWK", "TIU", "TKP"]).optional(),
    count: z.number().int().min(1).max(110).optional(),
    allowRepeatCat: z.boolean().optional(),
    requestId: z.string().optional(),
    planTaskId: z.string().optional(),
  })
  .strict();

export async function POST(req: Request) {
  const csrf = guardMutation(req);
  if (csrf) return csrf;
  const user = await requireUser();
  if (isResponse(user)) return user;
  try {
    const body = CreateSchema.parse(await req.json());
    const d = getDb();
    // Idempotensi pembuatan: requestId yang sama dalam 60 detik mengembalikan attempt aktif yang sama.
    if (body.requestId) {
      const existing = d
        .prepare("SELECT id FROM attempts WHERE user_id=? AND mode=? AND status='active' AND started_at > ? ORDER BY started_at DESC LIMIT 1")
        .get(user.id, body.mode, new Date(Date.now() - 60000).toISOString()) as { id: string } | undefined;
      if (existing && body.mode === "cat") {
        const cnt = d.prepare("SELECT COUNT(*) as n FROM attempt_items WHERE attempt_id=?").get(existing.id) as { n: number };
        return NextResponse.json({ attemptId: existing.id, count: cnt.n, reused: true });
      }
    }
    const result = createAttempt(d, user.id, body);
    return NextResponse.json(result, { status: 201 });
  } catch (e) {
    return handleError(e);
  }
}
