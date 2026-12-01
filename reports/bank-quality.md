# Laporan Kualitas Bank Soal

Dibangkitkan: 2026-12-01T08:12:52.093Z · Aturan: KepmenPANRB 674/2026

## Ringkasan terukur

- Total approved: **1098** soal · Famili: 1221 · Status lain: {"approved":1098,"rejected":123}
- Per seksi (learning/holdout): TIU 324/65 · TKP 293/90 · TWK 266/60
- Kebocoran holdout (famili lintas split): **0**
- Konflik kunci belum terselesaikan: **0** · Lisensi tidak dikenal: **0**

## Kesiapan CAT segar

Siap: defisit holdout 0 di semua seksi. Pool holdout mendukung **1 set CAT segar penuh** (bottleneck: TIU 65/35 per set). Catatan: satu akun yang sudah memakai set pertama tetap dapat CAT segar selama family belum pernah terekspos; cadangan target PRD 770 soal belum tercapai.

## Target vs realisasi

- Minimum learning beta (330): tercapai
- Penuh 45 hari (1.430): belum tercapai — jangan klaim full_45_day_ready.

## Status review

- Modul 110: approved via ai_assisted review — bukti: cek silang extractor kunci vs pembahasan 65/65 konsisten, argmax rubrik TKP vs pembahasan 45/45 konsisten, gate struktural 110/110. Review manusia oleh pemilik tetap dianjurkan sebelum disebut final.
- Generator TIU 87: approved via deterministic_solver — kunci dihitung solver independen; analitis diverifikasi unik via enumerasi permutasi.
- JalurASN 1.024: review substantif ai_assisted per soal 2026-12-01 (verdict: scripts/review/verdicts.jsonl): 901 approved (TWK 296/296, TIU 267/278, TKP 338/450), 123 rejected dengan alasan tercatat per soal (rubrik TKP tidak dapat dipertahankan, stimulus figural hilang di data teks, kunci analitis tidak unik). Split holdout diisi lebih dulu: TWK 60, TIU 36, TKP 90.
