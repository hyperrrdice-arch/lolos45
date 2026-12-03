import type Database from "better-sqlite3";
import { listApprovedIds } from "./questions";
import type { Section } from "@/domain/exam/taxonomy";

// Brief v1.1 F3: SATU sumber kebenaran ketersediaan CAT segar per akun.
// Dihitung dari FAMILI holdout yang belum pernah terekspos ke akun ini —
// dipakai lobi CAT, planner (hasFreshCat), dan pembuatan CAT agar ketiganya
// tidak pernah berbeda angka.
export const CAT_NEED: Record<Section, number> = { TWK: 30, TIU: 35, TKP: 45 };
export const SECTIONS: Section[] = ["TWK", "TIU", "TKP"];

export interface FreshCatAvailability {
  /** Famili segar (belum terekspos) per seksi. */
  families: Record<Section, number>;
  /** Paket utuh yang bisa dibentuk dari famili segar di luar paket privat utuh. */
  poolPackages: number;
  /** Paket privat utuh yang seluruh familinya belum terekspos (Brief F4). */
  completePackages: number;
  /** Total paket segar yang tersedia untuk akun ini. */
  packages: number;
  /** Kekurangan famili per seksi untuk membentuk satu paket lagi dari pool umum. */
  deficit: Record<Section, number>;
  canStart: boolean;
}

interface PoolEntry {
  id: string;
  section: Section;
  familyId: string;
  packageId: string | null;
}

function freshFamiliesBySection(pool: PoolEntry[], exposed: Set<string>): Record<Section, Set<string>> {
  const out: Record<Section, Set<string>> = { TWK: new Set(), TIU: new Set(), TKP: new Set() };
  for (const p of pool) if (!exposed.has(p.familyId)) out[p.section].add(p.familyId);
  return out;
}

export function freshCatAvailability(d: Database.Database, userId: string): FreshCatAvailability {
  const exposedRows = d.prepare("SELECT family_id FROM exposures WHERE user_id=?").all(userId) as { family_id: string }[];
  const exposed = new Set(exposedRows.map((r) => r.family_id));
  const pool = listApprovedIds(d, { split: "holdout" }) as PoolEntry[];

  // Paket privat utuh: semua famili paket belum terekspos DAN jumlah famili
  // per seksi memenuhi komposisi. Famili di dalam paket utuh tidak dihitung
  // ganda ke pool umum.
  const byPackage = new Map<string, PoolEntry[]>();
  for (const p of pool) {
    if (!p.packageId) continue;
    const arr = byPackage.get(p.packageId) ?? [];
    arr.push(p);
    byPackage.set(p.packageId, arr);
  }
  const completePackageIds = new Set<string>();
  for (const [pkg, entries] of byPackage) {
    const fams = freshFamiliesBySection(entries, exposed);
    const pkgFamilies = new Set(entries.map((e) => e.familyId));
    const allFresh = [...pkgFamilies].every((f) => !exposed.has(f));
    if (allFresh && SECTIONS.every((s) => fams[s].size >= CAT_NEED[s])) completePackageIds.add(pkg);
  }
  const poolOnly = pool.filter((p) => !p.packageId || !completePackageIds.has(p.packageId));
  const poolFams = freshFamiliesBySection(poolOnly, exposed);
  const families = {
    TWK: poolFams.TWK.size,
    TIU: poolFams.TIU.size,
    TKP: poolFams.TKP.size,
  } as Record<Section, number>;
  const poolPackages = Math.min(...SECTIONS.map((s) => Math.floor(families[s] / CAT_NEED[s])));
  const deficit = Object.fromEntries(
    SECTIONS.map((s) => [s, Math.max(0, CAT_NEED[s] - families[s])]),
  ) as Record<Section, number>;
  const packages = completePackageIds.size + poolPackages;
  return {
    families,
    poolPackages,
    completePackages: completePackageIds.size,
    packages,
    deficit,
    canStart: packages >= 1,
  };
}

/**
 * Pilih famili untuk satu CAT segar: utamakan satu paket privat utuh
 * (id paket terkecil, deterministik); bila tidak ada, pakai pool umum.
 * Mengembalikan daftar entri pool yang dipilih per seksi (satu soal per famili
 * dipilih pemanggil lewat composeCat) atau null bila tidak cukup.
 */
export function pickFreshPackageFamilies(
  pool: PoolEntry[],
  exposed: Set<string>,
): { packageId: string | null; familyIds: Set<string> } | null {
  const byPackage = new Map<string, PoolEntry[]>();
  for (const p of pool) {
    if (!p.packageId) continue;
    const arr = byPackage.get(p.packageId) ?? [];
    arr.push(p);
    byPackage.set(p.packageId, arr);
  }
  for (const pkg of [...byPackage.keys()].sort()) {
    const entries = byPackage.get(pkg)!;
    const fams = freshFamiliesBySection(entries, exposed);
    const pkgFamilies = new Set(entries.map((e) => e.familyId));
    const allFresh = [...pkgFamilies].every((f) => !exposed.has(f));
    if (allFresh && SECTIONS.every((s) => fams[s].size >= CAT_NEED[s])) {
      return { packageId: pkg, familyIds: pkgFamilies };
    }
  }
  const fams = freshFamiliesBySection(pool, exposed);
  if (!SECTIONS.every((s) => fams[s].size >= CAT_NEED[s])) return null;
  return { packageId: null, familyIds: new Set(pool.filter((p) => !exposed.has(p.familyId)).map((p) => p.familyId)) };
}
