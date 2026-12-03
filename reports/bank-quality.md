# Laporan Kualitas Bank Soal

Dibangkitkan: 2026-12-03T04:43:05.017Z · Aturan: KepmenPANRB 674/2026

## Ringkasan terukur

- Total approved: **1653** soal · Famili: 1776 · Status lain: {"approved":1653,"rejected":123}
- Per seksi (learning/holdout): TIU 324/310 · TKP 293/255 · TWK 266/205
- Kebocoran holdout (famili lintas split): **0**
- Konflik kunci belum terselesaikan: **0** · Lisensi tidak dikenal: **0**

## Kesiapan CAT segar

Siap: defisit holdout 0 di semua seksi. Pool holdout mendukung **5 set CAT segar penuh** (bottleneck: TIU 310/35 per set). Catatan: satu akun yang sudah memakai set pertama tetap dapat CAT segar selama family belum pernah terekspos; cadangan holdout kini **770 famili** (target PRD tercapai), termasuk 3 paket privat utuh yang dikonsumsi per paket.

## Target vs realisasi

- Minimum learning beta (330): tercapai
- Penuh 45 hari (total ≥ 1.430 dan cadangan holdout ≥ 770 famili): tercapai secara angka (total 1653, cadangan 770) — klaim tingkat rilis tetap disertai catatan: 215 holdout publik terekspos di repo publik dan review manusia pemilik tetap dianjurkan

## Status review

- Modul 110: approved via ai_assisted review — bukti: cek silang extractor kunci vs pembahasan 65/65 konsisten, argmax rubrik TKP vs pembahasan 45/45 konsisten, gate struktural 110/110. Review manusia oleh pemilik tetap dianjurkan sebelum disebut final.
- Generator TIU 87: approved via deterministic_solver — kunci dihitung solver independen; analitis diverifikasi unik via enumerasi permutasi.
- JalurASN 1.024: review substantif ai_assisted per soal 2026-12-01 (verdict: scripts/review/verdicts.jsonl): 901 approved (TWK 296/296, TIU 267/278, TKP 338/450), 123 rejected dengan alasan tercatat per soal (rubrik TKP tidak dapat dipertahankan, stimulus figural hilang di data teks, kunci analitis tidak unik). Split holdout diisi lebih dulu: TWK 60, TIU 36, TKP 90.
- Paket privat F4 (330): tiga paket CAT privat independen (3 × 110 soal holdout, disimpan di luar repo dan luar image Docker; manifes + REVIEW.md di workspace privat): TWK/TKP ai_assisted tulisan tangan, TIU deterministic_solver + analitis solusi unik. Validasi impor jalur resmi 330/330, audit kemiripan vs bank (6 soal diganti), uji komposisi CAT nyata 110/110 dari satu paket.
- Tambahan F5 (225): 225 soal holdout tambahan 2026-12-03: 4 soal ejaan JalurASN dipulihkan manual sebagai soal koreksi orisinal (jalurasn-ejaan-fixed.jsonl, proveniens tercatat) + 221 soal baru (f5-additions.jsonl: 122 generator terverifikasi solver/brute-force, 84 ai_assisted tulisan tangan, 15 soal makna kata diterbitkan ulang sebagai twk.bahasa). Cadangan holdout mencapai tepat 770 famili dan semua topik memenuhi minimum (≥25; tiu.induktif 35; tiu.figural.matriks 35).
