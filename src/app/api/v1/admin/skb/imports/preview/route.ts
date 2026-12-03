import { NextResponse } from "next/server";
import { getDb } from "@/server/db/db";
import { requireUser, isResponse, guardMutation, handleError, jsonError } from "@/server/api";
import { previewSkbImport, SKB_IMPORT_MAX_BYTES, type SkbSplit } from "@/server/services/skb-import";

// Preview (dry-run) impor skb-question.v1. Body = teks JSONL mentah;
// ?split=learning|simulation menetapkan split famili baru (default learning).
export async function POST(req: Request) {
  const csrf = guardMutation(req);
  if (csrf) return csrf;
  const user = await requireUser();
  if (isResponse(user)) return user;
  if (!user.isAdmin) return jsonError(403, "FORBIDDEN", "Hanya admin");
  try {
    const text = await req.text();
    if (Buffer.byteLength(text, "utf8") > SKB_IMPORT_MAX_BYTES) return jsonError(413, "TOO_LARGE", "Berkas melebihi 10MB");
    const splitParam = new URL(req.url).searchParams.get("split");
    const split: SkbSplit = splitParam === "simulation" ? "simulation" : "learning";
    const res = NextResponse.json(previewSkbImport(getDb(), user.id, text, split));
    res.headers.set("Cache-Control", "no-store");
    return res;
  } catch (e) {
    return handleError(e);
  }
}
