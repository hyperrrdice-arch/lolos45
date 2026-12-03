import { NextResponse } from "next/server";
import { getDb } from "@/server/db/db";
import { requireUser, isResponse, handleError } from "@/server/api";
import { getSkbProgress } from "@/server/services/skb";

export async function GET() {
  const user = await requireUser();
  if (isResponse(user)) return user;
  try {
    return NextResponse.json(getSkbProgress(getDb(), user.id), { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    return handleError(e);
  }
}
