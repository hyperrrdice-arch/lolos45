import { NextResponse } from "next/server";
import { getDb } from "@/server/db/db";
import { requireUser, isResponse, guardMutation, handleError, jsonError } from "@/server/api";
import { previewImport } from "@/server/services/importer";

export async function POST(req: Request) {
  const csrf = guardMutation(req);
  if (csrf) return csrf;
  const user = await requireUser();
  if (isResponse(user)) return user;
  if (!user.isAdmin) return jsonError(403, "FORBIDDEN", "Hanya admin");
  try {
    const text = await req.text();
    if (Buffer.byteLength(text, "utf8") > 10 * 1024 * 1024) return jsonError(413, "TOO_LARGE", "Berkas melebihi 10MB");
    return NextResponse.json(previewImport(getDb(), user.id, text));
  } catch (e) {
    return handleError(e);
  }
}
