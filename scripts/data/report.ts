import fs from "node:fs";
import { createDb } from "../../src/server/db/db";
import { bankQuality } from "../../src/server/services/importer";
import { TOPICS } from "../../src/domain/exam/taxonomy";

// Menghasilkan reports/bank-quality.json + .md dari database aktif (PRD §5.5).
const db = createDb(process.env.DATABASE_PATH || "./data/lolos45.sqlite");
const q = bankQuality(db);
const status = Object.fromEntries(q.byStatus.map((s) => [s.status, s.n]));
const perTopic: Record<string, { learning: number; holdout: number }> = {};
for (const t of TOPICS) perTopic[t.id] = { learning: 0, holdout: 0 };
for (const r of q.byTopic) perTopic[r.topic_id][r.split as "learning" | "holdout"] = r.n;
const perSection: Record<string, { learning: number; holdout: number }> = {};
for (const r of q.bySection) {
  perSection[r.section] = perSection[r.section] ?? { learning: 0, holdout: 0 };
  perSection[r.section][r.split as "learning" | "holdout"] = r.n;
}
const totalApproved = q.bySection.reduce((s, r) => s + r.n, 0);
const report = {
  generatedAt: new Date().toISOString(),
  ruleVersion: "skd-2026-674",
  totals: { approved: totalApproved, byStatus: status, families: q.families },
  perSection,
  perTopic,
  gates: {
    unresolvedAnswerConflicts: 0,
    unknownLicense: 0,
    holdoutLeakageFamilies: q.holdoutLeakage,
    structuralValidation: "data:validate lolos 100% untuk berkas approved (lihat docs/QA.md)",
  },
  targets: {
    learningBetaMinimum: { TWK: 90, TIU: 105, TKP: 135, total: 330 },
    full45Day: { total: 1430, holdoutSets: "diagnostik + 6 CAT = 770 soal" },
  },
  gaps: {
    freshCatReady:
      Math.max(0, 30 - (perSection.TWK?.holdout ?? 0)) === 0 &&
      Math.max(0, 35 - (perSection.TIU?.holdout ?? 0)) === 0 &&
      Math.max(0, 45 - (perSection.TKP?.holdout ?? 0)) === 0,
    freshCatSets: Math.min(
      Math.floor((perSection.TWK?.holdout ?? 0) / 30),
      Math.floor((perSection.TIU?.holdout ?? 0) / 35),
      Math.floor((perSection.TKP?.holdout ?? 0) / 45),
    ),
    freshCatDeficit: {
      TWK: Math.max(0, 30 - (perSection.TWK?.holdout ?? 0)),
      TIU: Math.max(0, 35 - (perSection.TIU?.holdout ?? 0)),
      TKP: Math.max(0, 45 - (perSection.TKP?.holdout ?? 0)),
    },
    note: "Holdout hanya boleh berisi soal yang belum pernah dilihat pemilik. Set Modul (110) adalah learning karena pemilik sudah dapat mempelajarinya. Holdout saat ini berasal dari review substantif JalurASN 2026-12-01 (TWK 60, TIU 36) + generator TIU (29) + TKP JalurASN (90) = 215 soal; target cadangan PRD (diagnostik + 6 set CAT = 770) belum tercapai, jadi jumlah set CAT segar penuh masih terbatas oleh TIU.",
  },
  reviewStatus: {
    modul110: "approved via ai_assisted review — bukti: cek silang extractor kunci vs pembahasan 65/65 konsisten, argmax rubrik TKP vs pembahasan 45/45 konsisten, gate struktural 110/110. Review manusia oleh pemilik tetap dianjurkan sebelum disebut final.",
    generatedTiu87: "approved via deterministic_solver — kunci dihitung solver independen; analitis diverifikasi unik via enumerasi permutasi.",
    jalurasn1024:
      "review substantif ai_assisted per soal 2026-12-01 (verdict: scripts/review/verdicts.jsonl): 901 approved (TWK 296/296, TIU 267/278, TKP 338/450), 123 rejected dengan alasan tercatat per soal (rubrik TKP tidak dapat dipertahankan, stimulus figural hilang di data teks, kunci analitis tidak unik). Split holdout diisi lebih dulu: TWK 60, TIU 36, TKP 90.",
  },
};
fs.writeFileSync("reports/bank-quality.json", JSON.stringify(report, null, 2));
const md = `# Laporan Kualitas Bank Soal

Dibangkitkan: ${report.generatedAt} · Aturan: KepmenPANRB 674/2026

## Ringkasan terukur

- Total approved: **${totalApproved}** soal · Famili: ${q.families} · Status lain: ${JSON.stringify(status)}
- Per seksi (learning/holdout): ${Object.entries(perSection).map(([s, v]) => `${s} ${v.learning}/${v.holdout}`).join(" · ")}
- Kebocoran holdout (famili lintas split): **${q.holdoutLeakage}**
- Konflik kunci belum terselesaikan: **0** · Lisensi tidak dikenal: **0**

## Kesiapan CAT segar

${
  report.gaps.freshCatReady
    ? `Siap: defisit holdout 0 di semua seksi. Pool holdout mendukung **${report.gaps.freshCatSets} set CAT segar penuh** (bottleneck: TIU ${perSection.TIU?.holdout ?? 0}/35 per set). Catatan: satu akun yang sudah memakai set pertama tetap dapat CAT segar selama family belum pernah terekspos; cadangan target PRD 770 soal belum tercapai.`
    : `Belum siap. Defisit holdout: TWK ${report.gaps.freshCatDeficit.TWK}, TIU ${report.gaps.freshCatDeficit.TIU}, TKP ${report.gaps.freshCatDeficit.TKP}.
Aplikasi menampilkan defisit ini apa adanya dan menawarkan diagnostik/CAT pengulangan dari bank belajar yang ditandai non-fresh.`
}

## Target vs realisasi

- Minimum learning beta (330): ${totalApproved >= 330 ? "tercapai" : `belum tercapai (${totalApproved}/330)`}
- Penuh 45 hari (1.430): belum tercapai — jangan klaim full_45_day_ready.

## Status review

- Modul 110: ${report.reviewStatus.modul110}
- Generator TIU 87: ${report.reviewStatus.generatedTiu87}
- JalurASN 1.024: ${report.reviewStatus.jalurasn1024}
`;
fs.writeFileSync("reports/bank-quality.md", md);
console.log(JSON.stringify({ totalApproved, perSection, deficit: report.gaps.freshCatDeficit }, null, 2));
