import { NextResponse } from "next/server";
import { getDb } from "@/server/db/db";
import { requireUser, isResponse, jsonError } from "@/server/api";
import { skbBankQuality } from "@/server/services/skb-import";

// Laporan kualitas bank SKB: hitungan per status/origin, famili layak per
// topik & split, total baris impor, registry sumber, dan kondisi perhatian.
export async function GET() {
  const user = await requireUser();
  if (isResponse(user)) return user;
  if (!user.isAdmin) return jsonError(403, "FORBIDDEN", "Hanya admin");
  const res = NextResponse.json(skbBankQuality(getDb()));
  res.headers.set("Cache-Control", "no-store");
  return res;
}
