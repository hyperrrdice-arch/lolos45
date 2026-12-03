import { NextResponse } from "next/server";
import { getDb } from "@/server/db/db";
import { requireUser, isResponse, jsonError } from "@/server/api";
import { listSkbReviewQueue } from "@/server/services/skb-import";

// Antrean review bank SKB. ?status= memfilter satu status; tanpa parameter
// tampil antrean kerja (draft/needs_review/quarantined).
export async function GET(req: Request) {
  const user = await requireUser();
  if (isResponse(user)) return user;
  if (!user.isAdmin) return jsonError(403, "FORBIDDEN", "Hanya admin");
  const status = new URL(req.url).searchParams.get("status") ?? undefined;
  const res = NextResponse.json({ questions: listSkbReviewQueue(getDb(), status) });
  res.headers.set("Cache-Control", "no-store");
  return res;
}
