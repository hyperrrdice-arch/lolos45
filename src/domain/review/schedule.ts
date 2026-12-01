// Penjadwalan review (PRD §4.3). Interval [1,3,7,14,30] hari.
// outcome: skor perolehan pada review terjadwal (TWK/TIU: 1 benar, 0 salah; TKP: 0..5).
export const REVIEW_INTERVALS = [1, 3, 7, 14, 30];

export interface ReviewState {
  step: number; // indeks interval saat ini (0-based)
  dueDate: string; // YYYY-MM-DD lokal
}

function addDays(dateStr: string, days: number): string {
  const d = new Date(`${dateStr}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Keadaan awal setelah jawaban pertama: step 0, jatuh tempo besok (PRD: new correct starts step 0 due tomorrow; wrong resets due next day). */
export function initialReview(today: string, _outcome: ReviewOutcome): ReviewState {
  void _outcome;
  return { step: 0, dueDate: addDays(today, 1) };
}

export interface ReviewOutcome {
  /** TWK/TIU: benar=true. TKP: gunakan tkpScore. */
  correct?: boolean;
  tkpScore?: number; // 0..5
  lowConfidence?: boolean;
  hintUsed?: boolean;
}

/**
 * Terapkan hasil review.
 * - Salah (atau TKP <=3): reset step 0, due besok.
 * - TKP 4, atau benar dengan confidence rendah / hint: tetap di step, interval berikutnya maks 3 hari.
 * - Benar tanpa bantuan (TKP 5): naik satu step setelah review terjadwal.
 * - Pengulangan ad hoc lebih awal tidak menaikkan step.
 */
export function advanceReview(
  state: ReviewState,
  today: string,
  outcome: ReviewOutcome,
  wasScheduled: boolean,
): ReviewState {
  const isTkp = typeof outcome.tkpScore === "number";
  const weak = isTkp ? outcome.tkpScore! <= 3 : outcome.correct === false;
  if (weak) return { step: 0, dueDate: addDays(today, 1) };

  const capped = isTkp ? outcome.tkpScore === 4 : outcome.lowConfidence || outcome.hintUsed;
  if (capped) {
    const days = Math.min(REVIEW_INTERVALS[state.step] ?? 30, 3);
    return { step: state.step, dueDate: addDays(today, Math.max(1, days)) };
  }
  // Benar penuh.
  if (!wasScheduled) {
    // Pengulangan ad hoc lebih awal: step dan jadwal TIDAK berubah (PRD §4.3).
    return state;
  }
  const nextStep = Math.min(state.step + 1, REVIEW_INTERVALS.length - 1);
  return { step: nextStep, dueDate: addDays(today, REVIEW_INTERVALS[nextStep]) };
}
