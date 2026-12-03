import { NextResponse } from "next/server";
import { getDb } from "@/server/db/db";
import { requireUser, isResponse, handleError } from "@/server/api";
import { getLessonBySlug, getCurrentTarget } from "@/server/services/skb";

export async function GET(_req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const user = await requireUser();
  if (isResponse(user)) return user;
  try {
    const { slug } = await params;
    const d = getDb();
    const target = getCurrentTarget(d, user.id);
    return NextResponse.json(getLessonBySlug(d, slug, target?.trackRevisionId ?? undefined), {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (e) {
    return handleError(e);
  }
}
