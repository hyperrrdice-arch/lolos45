// Perencana harian deterministik (PRD §4.1). Murni: input -> daftar tugas.
// Tidak ada tugas hukuman; total menit tidak melebihi anggaran harian.
import { TOPICS, type Section } from "../exam/taxonomy";
import { programDay } from "./dates";
import type { ReasonCode } from "./mastery";

export type TaskKind = "diagnostic" | "cat" | "analysis" | "review" | "lesson" | "drill" | "error_review" | "plan" | "recall" | "rest";

export interface PlanTask {
  kind: TaskKind;
  topicIds: string[];
  estimatedMinutes: number;
  targetCount: number | null;
  reasonCode: ReasonCode | "PROGRAM";
}

export interface TopicPriorityInput {
  topicId: string;
  priority: number;
  reasonCodes: ReasonCode[];
}

const CAT_DAYS = new Set([7, 14, 21, 28, 35]);
const OPTIONAL_CAT_DAYS = new Set([40, 42]);

export function isCatDay(day: number): boolean {
  return CAT_DAYS.has(day) || OPTIONAL_CAT_DAYS.has(day);
}

function scaleParts(parts: { kind: TaskKind; minutes: number }[], budget: number): { kind: TaskKind; minutes: number }[] {
  const total = parts.reduce((s, p) => s + p.minutes, 0);
  if (total <= budget) return parts;
  const factor = budget / total;
  const scaled = parts.map((p) => ({ ...p, minutes: Math.max(5, Math.floor(p.minutes * factor)) }));
  // Potong kelebihan dari bagian terbesar sampai pas.
  let sum = scaled.reduce((s, p) => s + p.minutes, 0);
  while (sum > budget) {
    const idx = scaled.reduce((mi, p, i) => (p.minutes > scaled[mi].minutes ? i : mi), 0);
    scaled[idx].minutes -= 1;
    sum -= 1;
  }
  return scaled;
}

/** Alokasi menit drill per topik: proporsional prioritas, satu topik maks 40% menit drill. */
export function allocateDrillMinutes(
  priorities: TopicPriorityInput[],
  drillMinutes: number,
  maxTopics = 3,
): { topicId: string; minutes: number; reasonCode: ReasonCode }[] {
  const sorted = [...priorities].sort((a, b) => b.priority - a.priority || a.topicId.localeCompare(b.topicId));
  const chosen = sorted.slice(0, maxTopics);
  if (!chosen.length || drillMinutes <= 0) return [];
  const totalP = chosen.reduce((s, c) => s + Math.max(0.01, c.priority), 0);
  const cap = Math.floor(drillMinutes * 0.4);
  const out = chosen.map((c) => ({
    topicId: c.topicId,
    minutes: Math.max(5, Math.round((Math.max(0.01, c.priority) / totalP) * drillMinutes)),
    reasonCode: c.reasonCodes[0] ?? "LOW_MASTERY",
  }));
  for (const o of out) if (o.minutes > cap && out.length > 1) o.minutes = cap;
  return out;
}

export function generateDayPlan(input: {
  startDate: string;
  today: string;
  dailyMinutes: number;
  priorities: TopicPriorityInput[];
  hasFreshCatAvailable: boolean;
}): PlanTask[] {
  const day = programDay(input.startDate, input.today);
  const budget = input.dailyMinutes;
  const tasks: PlanTask[] = [];
  const bySection = (s: Section) =>
    input.priorities.filter((p) => TOPICS.find((t) => t.id === p.topicId)?.section === s);

  if (day === 1) {
    if (budget < 100) {
      // Brief v1.1 F3 (ALR-04): anggaran di bawah 100 menit tidak boleh
      // menjanjikan diagnostik 100 menit. Hari pertama diisi pelajaran +
      // latihan + analisis; diagnostik dikerjakan dari lobi CAT sebagai
      // sesi penuh di luar janji rencana harian.
      const parts = scaleParts(
        [
          { kind: "lesson", minutes: 35 },
          { kind: "drill", minutes: 40 },
          { kind: "analysis", minutes: 25 },
        ],
        budget,
      );
      const topTopic = [...input.priorities].sort((a, b) => b.priority - a.priority || a.topicId.localeCompare(b.topicId))[0]?.topicId ?? TOPICS[0].id;
      for (const p of parts) {
        if (p.kind === "drill") {
          const alloc = allocateDrillMinutes(input.priorities, p.minutes);
          tasks.push({ kind: "drill", topicIds: alloc.map((a) => a.topicId), estimatedMinutes: p.minutes, targetCount: Math.max(5, Math.round(p.minutes / 3)), reasonCode: alloc[0]?.reasonCode ?? "PROGRAM" });
        } else if (p.kind === "lesson") {
          tasks.push({ kind: "lesson", topicIds: [topTopic], estimatedMinutes: p.minutes, targetCount: null, reasonCode: "PROGRAM" });
        } else {
          tasks.push({ kind: p.kind, topicIds: [], estimatedMinutes: p.minutes, targetCount: null, reasonCode: "PROGRAM" });
        }
      }
      return tasks;
    }
    const parts = scaleParts(
      [
        { kind: "diagnostic", minutes: 100 },
        { kind: "analysis", minutes: 50 },
      ],
      budget,
    );
    for (const p of parts)
      tasks.push({ kind: p.kind, topicIds: [], estimatedMinutes: p.minutes, targetCount: p.kind === "diagnostic" ? 110 : null, reasonCode: "PROGRAM" });
    return tasks;
  }

  if (isCatDay(day)) {
    if (input.hasFreshCatAvailable && budget >= 100) {
      const parts = scaleParts(
        [
          { kind: "cat", minutes: 100 },
          { kind: "analysis", minutes: 50 },
        ],
        budget,
      );
      for (const p of parts)
        tasks.push({ kind: p.kind, topicIds: [], estimatedMinutes: p.minutes, targetCount: p.kind === "cat" ? 110 : null, reasonCode: "PROGRAM" });
    } else {
      // Bank fresh tidak cukup: jangan sebut sesi pecah sebagai CAT standar.
      const parts = scaleParts(
        [
          { kind: "drill", minutes: 90 },
          { kind: "error_review", minutes: 40 },
          { kind: "review", minutes: 20 },
        ],
        budget,
      );
      for (const p of parts) {
        const alloc = p.kind === "drill" ? allocateDrillMinutes(input.priorities, p.minutes) : [];
        tasks.push({
          kind: p.kind,
          topicIds: alloc.map((a) => a.topicId),
          estimatedMinutes: p.minutes,
          targetCount: p.kind === "drill" ? 20 : null,
          reasonCode: alloc[0]?.reasonCode ?? "PROGRAM",
        });
      }
    }
    return tasks;
  }

  if (day >= 44) {
    const parts = scaleParts(
      [
        { kind: "recall", minutes: 45 },
        { kind: "rest", minutes: 15 },
      ],
      Math.min(budget, 90),
    );
    for (const p of parts)
      tasks.push({ kind: p.kind, topicIds: [], estimatedMinutes: p.minutes, targetCount: p.kind === "recall" ? 15 : null, reasonCode: "PROGRAM" });
    return tasks;
  }

  // Hari normal / remedial (2-6, 8-13, 15-20, 22-27, 29-34, 36-39, 41, 43)
  const parts = scaleParts(
    [
      { kind: "review", minutes: 25 },
      { kind: "lesson", minutes: 35 },
      { kind: "drill", minutes: 60 },
      { kind: "error_review", minutes: 25 },
      { kind: "plan", minutes: 5 },
    ],
    budget,
  );
  // Jaminan eksplorasi: topik pelajaran bergilir per seksi berdasarkan hari, ambil prioritas tertinggi seksi itu.
  const sections: Section[] = ["TWK", "TIU", "TKP"];
  const lessonSection = sections[(day - 2) % 3];
  const lessonCandidates = bySection(lessonSection).sort((a, b) => b.priority - a.priority || a.topicId.localeCompare(b.topicId));
  const lessonTopic = lessonCandidates[0]?.topicId ?? TOPICS.find((t) => t.section === lessonSection)!.id;

  for (const p of parts) {
    if (p.kind === "drill") {
      const alloc = allocateDrillMinutes(input.priorities, p.minutes);
      tasks.push({
        kind: "drill",
        topicIds: alloc.map((a) => a.topicId),
        estimatedMinutes: p.minutes,
        targetCount: Math.max(5, Math.round(p.minutes / 3)),
        reasonCode: alloc[0]?.reasonCode ?? "PROGRAM",
      });
    } else if (p.kind === "lesson") {
      tasks.push({ kind: "lesson", topicIds: [lessonTopic], estimatedMinutes: p.minutes, targetCount: null, reasonCode: "PROGRAM" });
    } else if (p.kind === "review") {
      const dueTopics = input.priorities.filter((p2) => p2.reasonCodes.includes("DUE_REVIEW")).map((p2) => p2.topicId);
      tasks.push({ kind: "review", topicIds: dueTopics.slice(0, 3), estimatedMinutes: p.minutes, targetCount: 10, reasonCode: dueTopics.length ? "DUE_REVIEW" : "PROGRAM" });
    } else {
      tasks.push({ kind: p.kind, topicIds: [], estimatedMinutes: p.minutes, targetCount: p.kind === "error_review" ? 8 : null, reasonCode: "PROGRAM" });
    }
  }
  return tasks;
}
