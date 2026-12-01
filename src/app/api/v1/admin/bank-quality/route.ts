import { NextResponse } from "next/server";
import { getDb } from "@/server/db/db";
import { requireUser, isResponse, jsonError } from "@/server/api";
import { bankQuality } from "@/server/services/importer";

export async function GET() {
  const user = await requireUser();
  if (isResponse(user)) return user;
  if (!user.isAdmin) return jsonError(403, "FORBIDDEN", "Hanya admin");
  return NextResponse.json(bankQuality(getDb()));
}
