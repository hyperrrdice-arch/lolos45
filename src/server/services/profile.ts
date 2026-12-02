import type Database from "better-sqlite3";
import { z } from "zod";
import { ServiceError } from "./attempts";

// DTO tulis Pengaturan (Brief v1.1 F2, SET-01/02): klien hanya mengirim enam
// kolom yang boleh diubah; kolom baca-saja (timezone, examProfileId, onboarded)
// tidak pernah diterima dari klien. Validasi ketat: tanggal kalender nyata,
// tanggal ujian >= tanggal mulai, anggaran 30-300 menit, target total <= 550
// dengan plafon per seksi resmi 150/175/225.

const SECTION_CAPS = { TWK: 150, TIU: 175, TKP: 225 } as const;

function isRealDate(s: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) return false;
  const y = Number(m[1]), mo = Number(m[2]), da = Number(m[3]);
  if (mo < 1 || mo > 12 || da < 1 || da > 31) return false;
  const dt = new Date(Date.UTC(y, mo - 1, da));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === da;
}

const dateField = z.string().refine(isRealDate, "Tanggal harus tanggal kalender yang nyata (YYYY-MM-DD)");

export const ProfilePatchSchema = z
  .object({
    startDate: dateField.optional(),
    examDate: dateField.nullable().optional(),
    dailyMinutes: z.number().int().min(30).max(300).optional(),
    targetTotal: z.number().int().min(0).max(550).optional(),
    targetSection: z
      .record(z.enum(["TWK", "TIU", "TKP"]), z.number().int().min(0).max(225))
      .superRefine((val, ctx) => {
        for (const [section, cap] of Object.entries(SECTION_CAPS)) {
          const v = (val as Record<string, number | undefined>)[section];
          if (v !== undefined && v > cap) {
            ctx.addIssue({ code: z.ZodIssueCode.custom, message: `Target ${section} melebihi maksimum ${cap}`, path: [section] });
          }
        }
      })
      .optional(),
    thresholdKind: z.enum(["general", "cumlaude_diaspora", "disability_papua", "athlete", "custom"]).optional(),
  })
  .strict();

export type ProfilePatch = z.infer<typeof ProfilePatchSchema>;

export interface StudyProfileView {
  startDate: string;
  examDate: string | null;
  timezone: string;
  dailyMinutes: number;
  targetTotal: number;
  targetSection: Record<string, number>;
  examProfileId: string;
  thresholdKind: string;
  onboarded: boolean;
}

export function readStudyProfile(d: Database.Database, userId: string): StudyProfileView | null {
  const row = d.prepare("SELECT * FROM study_profiles WHERE user_id=?").get(userId) as Record<string, unknown> | undefined;
  if (!row) return null;
  return {
    startDate: row.start_date as string,
    examDate: (row.exam_date as string) ?? null,
    timezone: row.timezone as string,
    dailyMinutes: row.daily_minutes as number,
    targetTotal: row.target_total as number,
    targetSection: JSON.parse(row.target_section_json as string),
    examProfileId: row.exam_profile_id as string,
    thresholdKind: row.threshold_kind as string,
    onboarded: row.onboarded === 1,
  };
}

/** Terapkan patch pengaturan secara atomik: validasi dulu, tulis sekali.
 *  Kegagalan validasi tidak mengubah baris yang tersimpan sama sekali. */
export function updateStudyProfile(d: Database.Database, userId: string, raw: unknown): StudyProfileView {
  const body = ProfilePatchSchema.parse(raw);
  const existing = d.prepare("SELECT * FROM study_profiles WHERE user_id=?").get(userId) as Record<string, unknown> | undefined;
  const next = {
    start_date: body.startDate ?? (existing?.start_date as string) ?? new Date().toISOString().slice(0, 10),
    exam_date: body.examDate !== undefined ? body.examDate : ((existing?.exam_date as string) ?? null),
    daily_minutes: body.dailyMinutes ?? ((existing?.daily_minutes as number) ?? 150),
    target_total: body.targetTotal ?? ((existing?.target_total as number) ?? 470),
    target_section_json: JSON.stringify(body.targetSection ?? (existing ? JSON.parse(existing.target_section_json as string) : { TWK: 120, TIU: 150, TKP: 200 })),
    threshold_kind: body.thresholdKind ?? ((existing?.threshold_kind as string) ?? "general"),
  };
  if (next.exam_date && next.exam_date < next.start_date) {
    throw new ServiceError("VALIDATION", 422, "Tanggal ujian tidak boleh sebelum tanggal mulai belajar.");
  }
  d.prepare(
    `INSERT INTO study_profiles(user_id, start_date, exam_date, daily_minutes, target_total, target_section_json, threshold_kind, onboarded)
     VALUES (@user, @start_date, @exam_date, @daily_minutes, @target_total, @target_section_json, @threshold_kind, 1)
     ON CONFLICT(user_id) DO UPDATE SET start_date=@start_date, exam_date=@exam_date, daily_minutes=@daily_minutes,
       target_total=@target_total, target_section_json=@target_section_json, threshold_kind=@threshold_kind, onboarded=1`,
  ).run({ user: userId, ...next });
  return readStudyProfile(d, userId)!;
}
