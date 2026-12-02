import { NextResponse } from "next/server";
import { getDb } from "@/server/db/db";
import { requireUser, isResponse, guardMutation, jsonError, handleError } from "@/server/api";
import { readStudyProfile, updateStudyProfile } from "@/server/services/profile";

export async function GET() {
  const user = await requireUser();
  if (isResponse(user)) return user;
  const profile = readStudyProfile(getDb(), user.id);
  if (!profile) return jsonError(404, "NOT_FOUND", "Profil belajar belum dibuat");
  return NextResponse.json({ profile });
}

export async function PATCH(req: Request) {
  const csrf = guardMutation(req);
  if (csrf) return csrf;
  const user = await requireUser();
  if (isResponse(user)) return user;
  try {
    const profile = updateStudyProfile(getDb(), user.id, await req.json());
    return NextResponse.json({ ok: true, profile });
  } catch (e) {
    return handleError(e);
  }
}
