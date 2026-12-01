import { NextResponse } from "next/server";
import { getDb } from "@/server/db/db";
import { requireUser, isResponse, handleError } from "@/server/api";
import { attemptMeta } from "@/server/services/attempts";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  if (isResponse(user)) return user;
  try {
    const { id } = await params;
    return NextResponse.json(attemptMeta(getDb(), user.id, id));
  } catch (e) {
    return handleError(e);
  }
}
