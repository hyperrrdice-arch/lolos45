import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/server/db/db";
import { requireUser, isResponse, guardMutation, handleError, jsonError } from "@/server/api";
import { reviewSkbQuestion } from "@/server/services/skb-import";

const Patch = z
  .object({
    verdict: z.enum(["approved", "rejected", "quarantined"]),
    method: z.string().min(1).max(120),
    reason: z.string().max(2000).optional(),
  })
  .strict();

// Keputusan review tercatat dengan identitas reviewer dari sesi admin —
// bukan dari body — agar audit trail tidak bisa dipalsukan klien.
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const csrf = guardMutation(req);
  if (csrf) return csrf;
  const user = await requireUser();
  if (isResponse(user)) return user;
  if (!user.isAdmin) return jsonError(403, "FORBIDDEN", "Hanya admin");
  try {
    const { id } = await params;
    const body = Patch.parse(await req.json());
    const result = reviewSkbQuestion(getDb(), id, {
      verdict: body.verdict,
      reviewer: `admin:${user.login}`,
      method: body.method,
      reason: body.reason,
    });
    return NextResponse.json({ ok: true, ...result });
  } catch (e) {
    return handleError(e);
  }
}
