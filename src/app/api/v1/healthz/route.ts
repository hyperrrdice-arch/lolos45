import { NextResponse } from "next/server";
import { getDb } from "@/server/db/db";

export async function GET() {
  try {
    const row = getDb().prepare("SELECT COUNT(*) as n FROM schema_migrations").get() as { n: number };
    return NextResponse.json({ ok: true, migrations: row.n });
  } catch {
    return NextResponse.json({ ok: false }, { status: 503 });
  }
}
