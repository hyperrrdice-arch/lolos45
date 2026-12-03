import type Database from "better-sqlite3";
import { generateDayPlan, type PlanTask } from "@/domain/learning/planner";
import { topicStats } from "./stats";
import { freshCatAvailability } from "./availability";
import { localDateString } from "@/domain/learning/dates";
import { newId } from "../auth/password";

export interface ProfileRow {
  start_date: string;
  exam_date: string | null;
  daily_minutes: number;
  target_total: number;
  target_section_json: string;
  threshold_kind: string;
  onboarded: number;
}

export function getProfile(d: Database.Database, userId: string): ProfileRow | null {
  return (d.prepare("SELECT * FROM study_profiles WHERE user_id=?").get(userId) as ProfileRow | undefined) ?? null;
}

export function hasFreshCat(d: Database.Database, userId: string): boolean {
  // Brief v1.1 F3: angka yang sama dengan lobi CAT & pembuatan CAT.
  return freshCatAvailability(d, userId).canStart;
}

/** Ambil rencana hari ini; buat bila belum ada. Tugas selesai tidak pernah ditulis ulang. */
export function getOrCreatePlan(d: Database.Database, userId: string, date: string) {
  const existing = d.prepare("SELECT * FROM plans WHERE user_id=? AND local_date=?").get(userId, date) as
    | { allocated_minutes: number; version: number }
    | undefined;
  if (existing) return readPlan(d, userId, date);
  const profile = getProfile(d, userId);
  if (!profile) return null;
  const stats = topicStats(d, userId);
  const tasks: PlanTask[] = generateDayPlan({
    startDate: profile.start_date,
    today: date,
    dailyMinutes: profile.daily_minutes,
    priorities: stats.map((s) => ({ topicId: s.topicId, priority: s.priority, reasonCodes: s.reasonCodes })),
    hasFreshCatAvailable: hasFreshCat(d, userId),
  });
  const total = tasks.reduce((s, t) => s + t.estimatedMinutes, 0);
  d.transaction(() => {
    d.prepare("INSERT INTO plans(user_id, local_date, version, allocated_minutes, generated_at) VALUES (?,?,1,?,?)").run(
      userId, date, total, new Date().toISOString(),
    );
    for (const t of tasks) {
      d.prepare(
        "INSERT INTO plan_tasks(id, user_id, local_date, kind, topic_ids_json, reason, minutes, target_count) VALUES (?,?,?,?,?,?,?,?)",
      ).run(newId("task_"), userId, date, t.kind, JSON.stringify(t.topicIds), t.reasonCode, t.estimatedMinutes, t.targetCount);
    }
  })();
  return readPlan(d, userId, date);
}

export function readPlan(d: Database.Database, userId: string, date: string) {
  const plan = d.prepare("SELECT * FROM plans WHERE user_id=? AND local_date=?").get(userId, date) as
    | { allocated_minutes: number }
    | undefined;
  if (!plan) return null;
  const tasks = d
    .prepare("SELECT * FROM plan_tasks WHERE user_id=? AND local_date=? ORDER BY rowid")
    .all(userId, date) as { id: string; kind: string; topic_ids_json: string; reason: string; minutes: number; target_count: number | null; status: string; completed_at: string | null; attempt_id: string | null }[];
  return {
    date,
    allocatedMinutes: plan.allocated_minutes,
    tasks: tasks.map((t) => ({
      id: t.id,
      kind: t.kind,
      topicIds: JSON.parse(t.topic_ids_json),
      reasonCode: t.reason,
      estimatedMinutes: t.minutes,
      targetCount: t.target_count,
      status: t.status,
      completedAt: t.completed_at,
      attemptId: t.attempt_id,
    })),
  };
}

/** Bangun ulang hanya tugas yang belum selesai (PRD §4.1): tugas selesai dipertahankan, sisanya diganti dengan anggaran sisa. */
export function rebuildPlan(d: Database.Database, userId: string, date: string) {
  const profile = getProfile(d, userId);
  if (!profile) return null;
  const completed = d
    .prepare("SELECT COALESCE(SUM(minutes),0) as m FROM plan_tasks WHERE user_id=? AND local_date=? AND status='done'")
    .get(userId, date) as { m: number };
  // Brief v1.1 F3 (ALR-04): sisa anggaran murni — tidak ada minimum yang
  // dihidupkan lagi setelah waktu habis. Anggaran habis = tidak ada tugas baru.
  const remaining = profile.daily_minutes - completed.m;
  if (remaining <= 0) return readPlan(d, userId, date);
  const stats = topicStats(d, userId);
  const tasks = generateDayPlan({
    startDate: profile.start_date,
    today: date,
    dailyMinutes: remaining,
    priorities: stats.map((s) => ({ topicId: s.topicId, priority: s.priority, reasonCodes: s.reasonCodes })),
    hasFreshCatAvailable: hasFreshCat(d, userId),
  });
  d.transaction(() => {
    d.prepare("DELETE FROM plan_tasks WHERE user_id=? AND local_date=? AND status='pending'").run(userId, date);
    d.prepare(
      `INSERT INTO plans(user_id, local_date, version, allocated_minutes, generated_at) VALUES (?,?,1,?,?)
       ON CONFLICT(user_id, local_date) DO UPDATE SET version=version+1, generated_at=excluded.generated_at`,
    ).run(userId, date, completed.m + tasks.reduce((s, t) => s + t.estimatedMinutes, 0), new Date().toISOString());
    for (const t of tasks) {
      d.prepare(
        "INSERT INTO plan_tasks(id, user_id, local_date, kind, topic_ids_json, reason, minutes, target_count) VALUES (?,?,?,?,?,?,?,?)",
      ).run(newId("task_"), userId, date, t.kind, JSON.stringify(t.topicIds), t.reasonCode, t.estimatedMinutes, t.targetCount);
    }
  })();
  return readPlan(d, userId, date);
}

export function todayString(): string {
  return localDateString();
}
