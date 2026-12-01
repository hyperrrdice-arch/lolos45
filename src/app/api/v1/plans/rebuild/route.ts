import { NextResponse } from "next/server";
import { getDb } from "@/server/db/db";
import { requireUser, isResponse, guardMutation, handleError } from "@/server/api";
import { rebuildPlan } from "@/server/services/plans";
import { localDateString } from "@/domain/learning/dates";

export async function POST(req: Request) {
  const csrf = guardMutation(req);
  if (csrf) return csrf;
  const user = await requireUser();
  if (isResponse(user)) return user;
  try {
    const body = (await req.json().catch(() => ({}))) as { date?: string };
    const plan = rebuildPlan(getDb(), user.id, body.date ?? localDateString());
    return NextResponse.json({ plan });
  } catch (e) {
    return handleError(e);
  }
}
