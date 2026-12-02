import { NextResponse } from "next/server";
import { getDb } from "@/server/db/db";
import { requireUser, isResponse, handleError, jsonError } from "@/server/api";
import { getAttemptRow } from "@/server/services/attempts";
import { evaluateThreshold, type ThresholdKind } from "@/domain/exam/profile";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  if (isResponse(user)) return user;
  try {
    const { id } = await params;
    const d = getDb();
    const att = getAttemptRow(d, user.id, id);
    if (!att.score_snapshot_json) return jsonError(409, "NOT_FINALIZED", "Hasil belum tersedia sebelum attempt diselesaikan");
    const result = JSON.parse(att.score_snapshot_json);
    const profile = JSON.parse(att.profile_snapshot_json) as { thresholdKind: ThresholdKind; nonstandard?: boolean };
    const items = d
      .prepare(
        `SELECT ai.position, ai.question_id, r.selected_option_id, r.earned_points, r.checked, s.topic_id, s.section
         FROM attempt_items ai JOIN responses r ON r.attempt_id=ai.attempt_id AND r.position=ai.position
         JOIN question_revisions s ON s.question_id=ai.question_id AND s.revision=ai.revision
         WHERE ai.attempt_id=? ORDER BY ai.position`,
      )
      .all(id) as { position: number; section: string }[];
    // Skala hasil mengikuti sesi (Brief v1.1 F2, HSL-02): maksimum = 5 x jumlah
    // item per seksi; ambang resmi hanya untuk CAT/diagnostik berkomposisi
    // standar lengkap (30/35/45) dan tidak nonstandar.
    const counts: Record<string, number> = {};
    for (const it of items) counts[it.section] = (counts[it.section] ?? 0) + 1;
    const maxBySection = Object.fromEntries(Object.entries(counts).map(([s, n]) => [s, n * 5]));
    const standardComposition = counts.TWK === 30 && counts.TIU === 35 && counts.TKP === 45;
    const thresholdApplicable =
      (att.mode === "cat" || att.mode === "diagnostic") && standardComposition && !profile.nonstandard;
    return NextResponse.json({
      result,
      threshold: thresholdApplicable ? evaluateThreshold(profile.thresholdKind ?? "general", result.bySection) : null,
      thresholdApplicable,
      standardComposition,
      maxTotal: items.length * 5,
      maxBySection,
      nonstandard: !!profile.nonstandard,
      freshness: att.freshness,
      mode: att.mode,
      qualityFlag: att.quality_flag,
      items,
    });
  } catch (e) {
    return handleError(e);
  }
}
