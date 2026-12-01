import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/server/db/db";
import { requireUser, isResponse, guardMutation, jsonError, handleError } from "@/server/api";

const PatchSchema = z
  .object({
    startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    examDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
    dailyMinutes: z.number().int().min(30).max(300).optional(),
    targetTotal: z.number().int().min(0).max(550).optional(),
    targetSection: z.record(z.enum(["TWK", "TIU", "TKP"]), z.number().int().min(0).max(225)).optional(),
    thresholdKind: z.enum(["general", "cumlaude_diaspora", "disability_papua", "athlete", "custom"]).optional(),
  })
  .strict();

export async function GET() {
  const user = await requireUser();
  if (isResponse(user)) return user;
  const row = getDb().prepare("SELECT * FROM study_profiles WHERE user_id=?").get(user.id) as Record<string, unknown> | undefined;
  if (!row) return jsonError(404, "NOT_FOUND", "Profil belajar belum dibuat");
  return NextResponse.json({
    profile: {
      startDate: row.start_date,
      examDate: row.exam_date,
      timezone: row.timezone,
      dailyMinutes: row.daily_minutes,
      targetTotal: row.target_total,
      targetSection: JSON.parse(row.target_section_json as string),
      examProfileId: row.exam_profile_id,
      thresholdKind: row.threshold_kind,
      onboarded: row.onboarded === 1,
    },
  });
}

export async function PATCH(req: Request) {
  const csrf = guardMutation(req);
  if (csrf) return csrf;
  const user = await requireUser();
  if (isResponse(user)) return user;
  try {
    const body = PatchSchema.parse(await req.json());
    const d = getDb();
    const existing = d.prepare("SELECT * FROM study_profiles WHERE user_id=?").get(user.id) as Record<string, unknown> | undefined;
    const next = {
      start_date: body.startDate ?? (existing?.start_date as string) ?? new Date().toISOString().slice(0, 10),
      exam_date: body.examDate !== undefined ? body.examDate : ((existing?.exam_date as string) ?? null),
      daily_minutes: body.dailyMinutes ?? ((existing?.daily_minutes as number) ?? 150),
      target_total: body.targetTotal ?? ((existing?.target_total as number) ?? 470),
      target_section_json: JSON.stringify(body.targetSection ?? (existing ? JSON.parse(existing.target_section_json as string) : { TWK: 120, TIU: 150, TKP: 200 })),
      threshold_kind: body.thresholdKind ?? ((existing?.threshold_kind as string) ?? "general"),
    };
    d.prepare(
      `INSERT INTO study_profiles(user_id, start_date, exam_date, daily_minutes, target_total, target_section_json, threshold_kind, onboarded)
       VALUES (@user, @start_date, @exam_date, @daily_minutes, @target_total, @target_section_json, @threshold_kind, 1)
       ON CONFLICT(user_id) DO UPDATE SET start_date=@start_date, exam_date=@exam_date, daily_minutes=@daily_minutes,
         target_total=@target_total, target_section_json=@target_section_json, threshold_kind=@threshold_kind, onboarded=1`,
    ).run({ user: user.id, ...next });
    return NextResponse.json({ ok: true });
  } catch (e) {
    return handleError(e);
  }
}
