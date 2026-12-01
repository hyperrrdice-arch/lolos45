// Scoring deterministik SKD (PRD §2, §4.4). Murni, tanpa I/O.
// TWK/TIU: benar 5, selain itu 0. TKP: nilai opsi terpilih 1-5, kosong 0.
import type { Section } from "./taxonomy";

export interface ScorableItem {
  section: Section;
  /** Untuk TWK/TIU: ID opsi benar. Untuk TKP: null. */
  correctOptionId: string | null;
  /** Untuk TKP: peta optionId -> bobot 1..5. Untuk TWK/TIU: null. */
  optionScores: Record<string, number> | null;
}

export function scoreItem(item: ScorableItem, selectedOptionId: string | null): number {
  if (!selectedOptionId) return 0;
  if (item.section === "TKP") {
    const v = item.optionScores?.[selectedOptionId];
    return typeof v === "number" ? v : 0;
  }
  return item.correctOptionId && selectedOptionId === item.correctOptionId ? 5 : 0;
}

export interface ScoreBreakdown {
  bySection: Record<Section, number>;
  total: number;
  answered: number;
  blank: number;
}

export function scoreAttempt(
  items: ScorableItem[],
  answers: (string | null)[],
): ScoreBreakdown {
  const bySection: Record<Section, number> = { TWK: 0, TIU: 0, TKP: 0 };
  let answered = 0;
  items.forEach((item, i) => {
    const sel = answers[i] ?? null;
    if (sel) answered++;
    bySection[item.section] += scoreItem(item, sel);
  });
  return {
    bySection,
    total: bySection.TWK + bySection.TIU + bySection.TKP,
    answered,
    blank: items.length - answered,
  };
}
