// Estimasi penguasaan v1 (PRD §4.2) — heuristik transparan, BUKAN probabilitas terkalibrasi.
// m = (2 + Σ w·x) / (4 + Σ w), w = 0.97^ageDays, dari maks 30 pertemuan pertama terakhir per topik.
export interface Encounter {
  /** Skor perolehan ternormalisasi: TWK/TIU 0|1; TKP earned/5 (kosong 0). */
  fraction: number;
  ageDays: number;
}

export interface Mastery {
  m: number | null; // null bila n=0 ("Belum diukur")
  n: number;
  confidence: number;
  label: "Belum diukur" | "Data terbatas" | "Terukur";
}

export function computeMastery(encounters: Encounter[]): Mastery {
  const sample = encounters.slice(0, 30);
  const n = sample.length;
  if (n === 0) return { m: null, n: 0, confidence: 0, label: "Belum diukur" };
  let sw = 0;
  let swx = 0;
  for (const e of sample) {
    const w = Math.pow(0.97, Math.max(0, e.ageDays));
    sw += w;
    swx += w * e.fraction;
  }
  return {
    m: (2 + swx) / (4 + sw),
    n,
    confidence: Math.min(1, n / 15),
    label: n < 5 ? "Data terbatas" : "Terukur",
  };
}

export type ReasonCode = "LOW_MASTERY" | "DUE_REVIEW" | "SLOW_PACE" | "NEW_TOPIC" | "SECTION_GAP";

/**
 * Prioritas topik (PRD §4.2):
 * p = .55(1-m) + .20·min(1, overdue/5) + .15·pacePenalty + .10(1-confidence)
 * Topik belum diukur memakai m=.5 dan penalti pace 0. Pengali 1.25 per seksi bila CAT fresh
 * terakhir gagal ambang seksi itu — diterapkan pemanggil lewat sectionBoost.
 */
export function topicPriority(input: {
  mastery: Mastery;
  overdueCount: number;
  medianSeconds: number | null;
  targetSeconds: number;
  sectionBoost?: boolean;
}): number {
  const m = input.mastery.m ?? 0.5;
  const pace =
    input.medianSeconds == null
      ? 0
      : Math.max(0, Math.min(1, input.medianSeconds / input.targetSeconds - 1));
  let p =
    0.55 * (1 - m) +
    0.2 * Math.min(1, input.overdueCount / 5) +
    0.15 * pace +
    0.1 * (1 - input.mastery.confidence);
  if (input.sectionBoost) p *= 1.25;
  return p;
}

export function reasonCodesFor(input: {
  mastery: Mastery;
  overdueCount: number;
  medianSeconds: number | null;
  targetSeconds: number;
  sectionGap: boolean;
}): ReasonCode[] {
  const codes: ReasonCode[] = [];
  if (input.mastery.n === 0) codes.push("NEW_TOPIC");
  else if ((input.mastery.m ?? 1) < 0.55) codes.push("LOW_MASTERY");
  if (input.overdueCount > 0) codes.push("DUE_REVIEW");
  if (input.medianSeconds != null && input.medianSeconds > input.targetSeconds) codes.push("SLOW_PACE");
  if (input.sectionGap) codes.push("SECTION_GAP");
  return codes.length ? codes : ["LOW_MASTERY"];
}

/** Target detik per soal (heuristik latihan PRD §4.2). */
export const TARGET_SECONDS: Record<string, number> = { TWK: 45, TIU: 80, TKP: 45 };
