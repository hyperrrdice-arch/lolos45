// Profil aturan SKD — KepmenPANRB 674/2026 (terverifikasi dari PDF resmi JDIH, 2026-12-01).
// SHA256 PDF: fd9ae6ee6a8fcab0fe4bbb77f8d938030536ed90024a4fce358502e744ec7081
import type { Section } from "./taxonomy";

export const RULE_VERSION = "skd-2026-674";

export interface SectionRule {
  section: Section;
  questionCount: number;
  maxScore: number;
  /** Ambang batas kebutuhan umum; null bila profil memakai predikat kumulatif. */
  generalThreshold: number | null;
}

export interface ExamProfile {
  id: string;
  version: string;
  sourceUrl: string;
  pdfUrl: string;
  pdfSha256: string;
  effectiveDate: string; // tanggal dokumen
  durationSeconds: number;
  durationSecondsSpecial: number; // disabilitas sensorik netra, kebutuhan khusus disabilitas
  sections: SectionRule[];
  totalQuestions: number;
  totalMaxScore: number;
}

export const PROFILE_GENERAL: ExamProfile = {
  id: "skd-2026-general",
  version: RULE_VERSION,
  sourceUrl:
    "https://jdih.menpan.go.id/dokumen-hukum/keputusan-menteri-pendayagunaan-aparatur-negara-dan-reformasi-birokrasi-nomor-674-tahun-2026-tentang-2140",
  pdfUrl: "https://data-jdih.menpan.go.id/dokumen/2026kepmenpanrb674.pdf",
  pdfSha256: "fd9ae6ee6a8fcab0fe4bbb77f8d938030536ed90024a4fce358502e744ec7081",
  effectiveDate: "2026-11-20",
  durationSeconds: 100 * 60,
  durationSecondsSpecial: 130 * 60,
  sections: [
    { section: "TWK", questionCount: 30, maxScore: 150, generalThreshold: 65 },
    { section: "TIU", questionCount: 35, maxScore: 175, generalThreshold: 80 },
    { section: "TKP", questionCount: 45, maxScore: 225, generalThreshold: 166 },
  ],
  totalQuestions: 110,
  totalMaxScore: 550,
};

export type ThresholdKind = "general" | "cumlaude_diaspora" | "disability_papua" | "athlete" | "custom";

export interface ThresholdResult {
  status: "meets" | "below" | "unknown";
  label: string;
}

/**
 * Predikat ambang batas. Skor yang memenuhi ambang disebut
 * "Memenuhi ambang batas latihan" — BUKAN "Lolos CPNS" (peringkat & formasi menentukan).
 */
export function evaluateThreshold(
  kind: ThresholdKind,
  scores: Record<Section, number>,
): ThresholdResult {
  const total = scores.TWK + scores.TIU + scores.TKP;
  switch (kind) {
    case "general": {
      const ok = PROFILE_GENERAL.sections.every(
        (s) => scores[s.section] >= (s.generalThreshold ?? Infinity),
      );
      return ok
        ? { status: "meets", label: "Memenuhi ambang batas latihan" }
        : { status: "below", label: "Belum memenuhi ambang batas latihan" };
    }
    case "cumlaude_diaspora": {
      const ok = total >= 311 && scores.TIU >= 85;
      return ok
        ? { status: "meets", label: "Memenuhi ambang batas latihan" }
        : { status: "below", label: "Belum memenuhi ambang batas latihan" };
    }
    case "disability_papua": {
      const ok = total >= 286 && scores.TIU >= 60;
      return ok
        ? { status: "meets", label: "Memenuhi ambang batas latihan" }
        : { status: "below", label: "Belum memenuhi ambang batas latihan" };
    }
    case "athlete":
      // Ambang = nilai terendah pelamar pada kebutuhan olahragawan berprestasi; tidak dapat dihitung lokal.
      return { status: "unknown", label: "Tidak dapat dinilai" };
    case "custom":
      return { status: "unknown", label: "Tidak dapat dinilai" };
  }
}
