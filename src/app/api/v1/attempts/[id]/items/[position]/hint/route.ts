import { NextResponse } from "next/server";
import { getDb } from "@/server/db/db";
import { requireUser, isResponse, guardMutation, handleError } from "@/server/api";
import { markHint } from "@/server/services/attempts";

export async function POST(req: Request, { params }: { params: Promise<{ id: string; position: string }> }) {
  const csrf = guardMutation(req);
  if (csrf) return csrf;
  const user = await requireUser();
  if (isResponse(user)) return user;
  try {
    const { id, position } = await params;
    markHint(getDb(), user.id, id, parseInt(position, 10));
    return NextResponse.json({ ok: true, hintUsed: true });
  } catch (e) {
    return handleError(e);
  }
}
