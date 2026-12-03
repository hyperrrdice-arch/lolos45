import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/server/db/db";
import { requireUser, isResponse, guardMutation, handleError } from "@/server/api";
import { getCurrentTarget, listTargets, listPublishedTracks, setTarget } from "@/server/services/skb";

// Skema ketat: client TIDAK dapat menetapkan status verifikasi (Brief SKB).
const PatchSchema = z
  .object({
    trackRevisionId: z.string().min(1).optional(),
    procurementYear: z.number().int().min(2000).max(2100).optional(),
    agency: z.string().max(200).optional(),
    positionName: z.string().max(200).optional(),
    level: z.string().max(100).optional(),
    differentiator: z.string().max(200).optional(),
    announcementUrl: z.string().url().max(500).optional(),
  })
  .strict();

export async function GET() {
  const user = await requireUser();
  if (isResponse(user)) return user;
  try {
    const d = getDb();
    return NextResponse.json(
      { target: getCurrentTarget(d, user.id), history: listTargets(d, user.id), tracks: listPublishedTracks(d) },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (e) {
    return handleError(e);
  }
}

export async function PATCH(req: Request) {
  const csrf = guardMutation(req);
  if (csrf) return csrf;
  const user = await requireUser();
  if (isResponse(user)) return user;
  try {
    const body = PatchSchema.parse(await req.json());
    return NextResponse.json({ target: setTarget(getDb(), user.id, body) }, { status: 200, headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    return handleError(e);
  }
}
