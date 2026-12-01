import { NextResponse } from "next/server";
import { getDb } from "@/server/db/db";
import { requireUser, isResponse } from "@/server/api";

export async function GET() {
  const user = await requireUser();
  if (isResponse(user)) return user;
  const rows = getDb()
    .prepare("SELECT * FROM mistake_entries WHERE user_id=? ORDER BY created_at DESC LIMIT 100")
    .all(user.id);
  return NextResponse.json({ mistakes: rows });
}
