import { NextResponse } from "next/server";
import { getDb } from "@/server/db/db";
import { requireUser, isResponse, guardMutation, handleError } from "@/server/api";
import { finalizeAttempt, getAttemptRow } from "@/server/services/attempts";
import { evaluateThreshold, type ThresholdKind } from "@/domain/exam/profile";

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const csrf = guardMutation(req);
  if (csrf) return csrf;
  const user = await requireUser();
  if (isResponse(user)) return user;
  try {
    const { id } = await params;
    const d = getDb();
    const { result } = finalizeAttempt(d, user.id, id);
    const att = getAttemptRow(d, user.id, id);
    const profile = JSON.parse(att.profile_snapshot_json) as { thresholdKind: ThresholdKind; nonstandard?: boolean };
    const threshold = evaluateThreshold(profile.thresholdKind ?? "general", result.bySection);
    return NextResponse.json({ result, threshold, nonstandard: !!profile.nonstandard, freshness: att.freshness, mode: att.mode });
  } catch (e) {
    return handleError(e);
  }
}
