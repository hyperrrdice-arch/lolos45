import { NextResponse } from "next/server";
import { getDb } from "@/server/db/db";
import { requireUser, isResponse, guardMutation, handleError, jsonError } from "@/server/api";
import { commitSkbImport } from "@/server/services/skb-import";

// Commit preview impor SKB: hanya admin pemilik preview; validasi ulang
// transaksional di service; item masuk sebagai needs_review.
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const csrf = guardMutation(req);
  if (csrf) return csrf;
  const user = await requireUser();
  if (isResponse(user)) return user;
  if (!user.isAdmin) return jsonError(403, "FORBIDDEN", "Hanya admin");
  try {
    const { id } = await params;
    const res = NextResponse.json(commitSkbImport(getDb(), id, user.id));
    res.headers.set("Cache-Control", "no-store");
    return res;
  } catch (e) {
    return handleError(e);
  }
}
