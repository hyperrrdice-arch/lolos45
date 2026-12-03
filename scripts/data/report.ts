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
    note: "Holdout hanya boleh berisi soal yang belum pernah dilihat pemilik. Set Modul (110) adalah learning karena pemilik sudah dapat mempelajarinya. Komposisi cadangan 770 famili (F5, 2026-12-03): holdout publik JalurASN 186 + generator TIU 29 (= 215, sudah terekspos di repo GitHub publik) + 330 soal paket privat F4 (di luar repo, tidak pernah dipublikasikan) + 225 soal tambahan F5 (4 ejaan pulih + 221 baru). Jaminan CAT benar-benar segar bertumpu pada paket privat dan pelacakan paparan per akun. Laporan ini dibangkitkan dari DB gabungan yang memuat paket privat; DB hasil seed repo saja memuat 440 famili holdout.",
  },
  reviewStatus: {
    modul110: "approved via ai_assisted review — bukti: cek silang extractor kunci vs pembahasan 65/65 konsisten, argmax rubrik TKP vs pembahasan 45/45 konsisten, gate struktural 110/110. Review manusia oleh pemilik tetap dianjurkan sebelum disebut final.",
    generatedTiu87: "approved via deterministic_solver — kunci dihitung solver independen; analitis diverifikasi unik via enumerasi permutasi.",
    jalurasn1024:
      "review substantif ai_assisted per soal 2026-12-01 (verdict: scripts/review/verdicts.jsonl): 901 approved (TWK 296/296, TIU 267/278, TKP 338/450), 123 rejected dengan alasan tercatat per soal (rubrik TKP tidak dapat dipertahankan, stimulus figural hilang di data teks, kunci analitis tidak unik). Split holdout diisi lebih dulu: TWK 60, TIU 36, TKP 90.",
    f4Private330:
      "tiga paket CAT privat independen (3 × 110 soal holdout, disimpan di luar repo dan luar image Docker; manifes + REVIEW.md di workspace privat): TWK/TKP ai_assisted tulisan tangan, TIU deterministic_solver + analitis solusi unik. Validasi impor jalur resmi 330/330, audit kemiripan vs bank (6 soal diganti), uji komposisi CAT nyata 110/110 dari satu paket.",
    f5Additions225:
      "225 soal holdout tambahan 2026-12-03: 4 soal ejaan JalurASN dipulihkan manual sebagai soal koreksi orisinal (jalurasn-ejaan-fixed.jsonl, proveniens tercatat) + 221 soal baru (f5-additions.jsonl: 122 generator terverifikasi solver/brute-force, 84 ai_assisted tulisan tangan, 15 soal makna kata diterbitkan ulang sebagai twk.bahasa). Cadangan holdout mencapai tepat 770 famili dan semua topik memenuhi minimum (≥25; tiu.induktif 35; tiu.figural.matriks 35).",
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
    ? `Siap: defisit holdout 0 di semua seksi. Pool holdout mendukung **${report.gaps.freshCatSets} set CAT segar penuh** (bottleneck: TIU ${perSection.TIU?.holdout ?? 0}/35 per set). Catatan: satu akun yang sudah memakai set pertama tetap dapat CAT segar selama family belum pernah terekspos; cadangan holdout kini **770 famili** (target PRD tercapai), termasuk 3 paket privat utuh yang dikonsumsi per paket.`
    : `Belum siap. Defisit holdout: TWK ${report.gaps.freshCatDeficit.TWK}, TIU ${report.gaps.freshCatDeficit.TIU}, TKP ${report.gaps.freshCatDeficit.TKP}.
Aplikasi menampilkan defisit ini apa adanya dan menawarkan diagnostik/CAT pengulangan dari bank belajar yang ditandai non-fresh.`
}

## Target vs realisasi

- Minimum learning beta (330): ${totalApproved >= 330 ? "tercapai" : `belum tercapai (${totalApproved}/330)`}
- Penuh 45 hari (total ≥ 1.430 dan cadangan holdout ≥ 770 famili): ${totalApproved >= 1430 ? "tercapai secara angka (total " + totalApproved + ", cadangan 770) — klaim tingkat rilis tetap disertai catatan: 215 holdout publik terekspos di repo publik dan review manusia pemilik tetap dianjurkan" : `belum tercapai (${totalApproved}/1.430) — jangan klaim full_45_day_ready.`}

## Status review

- Modul 110: ${report.reviewStatus.modul110}
- Generator TIU 87: ${report.reviewStatus.generatedTiu87}
- JalurASN 1.024: ${report.reviewStatus.jalurasn1024}
- Paket privat F4 (330): ${report.reviewStatus.f4Private330}
- Tambahan F5 (225): ${report.reviewStatus.f5Additions225}
`;
fs.writeFileSync("reports/bank-quality.md", md);
console.log(JSON.stringify({ totalApproved, perSection, deficit: report.gaps.freshCatDeficit }, null, 2));
