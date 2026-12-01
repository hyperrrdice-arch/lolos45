// Utilitas tanggal lokal Asia/Jakarta (PRD §4.1). Tanggal kalender selalu string YYYY-MM-DD lokal;
// elapsed time dihitung dari timestamp UTC.
export const TZ = "Asia/Jakarta";

export function localDateString(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

export function addLocalDays(dateStr: string, days: number): string {
  const d = new Date(`${dateStr}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function diffLocalDays(from: string, to: string): number {
  const a = new Date(`${from}T12:00:00Z`).getTime();
  const b = new Date(`${to}T12:00:00Z`).getTime();
  return Math.round((b - a) / 86400000);
}

/** Nomor hari program 1..45 (di-clamp). */
export function programDay(startDate: string, today: string): number {
  const d = diffLocalDays(startDate, today) + 1;
  return Math.max(1, Math.min(45, d));
}
