import { NextResponse } from "next/server";
import { getDb } from "@/server/db/db";
import { requireUser, isResponse, guardMutation, handleError } from "@/server/api";
import { finalizeSkbAttempt } from "@/server/services/skb";

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const csrf = guardMutation(req);
  if (csrf) return csrf;
  const user = await requireUser();
  if (isResponse(user)) return user;
  try {
    const { id } = await params;
    const out = finalizeSkbAttempt(getDb(), user.id, id);
    return NextResponse.json(out, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    return handleError(e);
  }
}
