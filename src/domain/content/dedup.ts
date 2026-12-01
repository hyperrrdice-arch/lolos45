import { createHash } from "node:crypto";
import type { Question } from "@/lib/contracts/question";

// Dedup (PRD §5.2.4): hash eksak stem+opsi (urutan opsi tidak berpengaruh),
// near-duplicate via Jaccard trigram kata >= 0.8 ditandai untuk reviewer (tidak dihapus otomatis).
export function normalizeText(s: string): string {
  // Simbol figural (panah, bentuk geometris = kategori \p{S}) dipertahankan:
  // tanpa itu, soal figural yang berbeda bisa ter-hash identik.
  return s.normalize("NFC").toLowerCase().replace(/\s+/g, " ").replace(/[^\p{L}\p{N}\p{S} ]/gu, "").trim();
}

export function exactHash(q: Pick<Question, "stem" | "options">): string {
  const opts = q.options.map((o) => normalizeText(o.text)).sort().join("|");
  return createHash("sha256").update(`${normalizeText(q.stem)}::${opts}`).digest("hex");
}

function trigrams(text: string): Set<string> {
  const words = normalizeText(text).split(" ").filter(Boolean);
  const set = new Set<string>();
  for (let i = 0; i + 2 < words.length; i++) set.add(words.slice(i, i + 3).join(" "));
  if (!set.size && words.length) set.add(words.join(" "));
  return set;
}

export function jaccard(a: Set<string>, b: Set<string>): number {
  if (!a.size || !b.size) return 0;
  let inter = 0;
  for (const x of a) if (b.has(x)) inter++;
  return inter / (a.size + b.size - inter);
}

export interface DedupResult {
  exactDuplicateOf: string | null;
  nearDuplicateOf: string | null;
  conflictingAnswer: boolean;
}

export function checkDuplicate(
  candidate: Question,
  existing: Question[],
  hashIndex: Map<string, Question>,
): DedupResult {
  const h = exactHash(candidate);
  const exact = hashIndex.get(h);
  if (exact && exact.id !== candidate.id) {
    const conflict =
      exact.section === "TKP"
        ? JSON.stringify(exact.optionScores) !== JSON.stringify(candidate.optionScores)
        : exact.correctOptionId !== candidate.correctOptionId;
    return { exactDuplicateOf: exact.id, nearDuplicateOf: null, conflictingAnswer: conflict };
  }
  const tri = trigrams(candidate.stem);
  for (const e of existing) {
    if (e.id === candidate.id) continue;
    if (jaccard(tri, trigrams(e.stem)) >= 0.8) {
      const conflict =
        e.section === "TKP"
          ? JSON.stringify(e.optionScores) !== JSON.stringify(candidate.optionScores)
          : e.correctOptionId !== candidate.correctOptionId;
      return { exactDuplicateOf: null, nearDuplicateOf: e.id, conflictingAnswer: conflict };
    }
  }
  return { exactDuplicateOf: null, nearDuplicateOf: null, conflictingAnswer: false };
}
