import { NextResponse } from "next/server";
import { getDb } from "@/server/db/db";
import { requireUser, isResponse, guardMutation, handleError, jsonError } from "@/server/api";
import { SkbSourceSchema } from "@/domain/skb/source";
import { listSkbSources, syncSkbSources } from "@/server/services/skb-import";

// Registry sumber SKB (Brief Upgrade SKB F2). Baca & tulis hanya admin.
export async function GET() {
  const user = await requireUser();
  if (isResponse(user)) return user;
  if (!user.isAdmin) return jsonError(403, "FORBIDDEN", "Hanya admin");
  const res = NextResponse.json({ sources: listSkbSources(getDb()) });
  res.headers.set("Cache-Control", "no-store");
  return res;
}

export async function POST(req: Request) {
  const csrf = guardMutation(req);
  if (csrf) return csrf;
  const user = await requireUser();
  if (isResponse(user)) return user;
  if (!user.isAdmin) return jsonError(403, "FORBIDDEN", "Hanya admin");
  try {
    const entry = SkbSourceSchema.parse(await req.json());
    const result = syncSkbSources(getDb(), [entry]);
    return NextResponse.json({ ok: true, ...result });
  } catch (e) {
    return handleError(e);
  }
}
