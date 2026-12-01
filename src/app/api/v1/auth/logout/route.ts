import { NextResponse } from "next/server";
import { revokeSession } from "@/server/auth/session";
import { guardMutation } from "@/server/api";

export async function POST(req: Request) {
  const csrf = guardMutation(req);
  if (csrf) return csrf;
  await revokeSession();
  return NextResponse.json({ ok: true });
}
