import { NextResponse } from "next/server";
import { getDb } from "@/server/db/db";
import { requireUser, isResponse, guardMutation, handleError } from "@/server/api";
import { checkPractice, getItem } from "@/server/services/attempts";

export async function POST(req: Request, { params }: { params: Promise<{ id: string; position: string }> }) {
  const csrf = guardMutation(req);
  if (csrf) return csrf;
  const user = await requireUser();
  if (isResponse(user)) return user;
  try {
    const { id, position } = await params;
    const pos = parseInt(position, 10);
    const d = getDb();
    const check = checkPractice(d, user.id, id, pos);
    const item = getItem(d, user.id, id, pos);
    return NextResponse.json({ ...check, item });
  } catch (e) {
    return handleError(e);
  }
}
