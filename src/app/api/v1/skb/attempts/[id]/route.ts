import { NextResponse } from "next/server";
import { getDb } from "@/server/db/db";
import { requireUser, isResponse, handleError } from "@/server/api";
import { skbAttemptMeta } from "@/server/services/skb";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  if (isResponse(user)) return user;
  try {
    const { id } = await params;
    return NextResponse.json(skbAttemptMeta(getDb(), user.id, id), { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    return handleError(e);
  }
}
