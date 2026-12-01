# Laporan Kualitas Bank Soal

Dibangkitkan: 2026-12-01T07:50:44.588Z · Aturan: KepmenPANRB 674/2026

## Ringkasan terukur

- Total approved: **197** soal · Famili: 1221 · Status lain: {"approved":197,"needs_review":1024}
- Per seksi (learning/holdout): TIU 93/29 · TKP 45/0 · TWK 30/0
- Kebocoran holdout (famili lintas split): **0**
- Konflik kunci belum terselesaikan: **0** · Lisensi tidak dikenal: **0**

## Kesiapan CAT segar

Belum siap. Defisit holdout: TWK 30, TIU 6, TKP 45.
Aplikasi menampilkan defisit ini apa adanya dan menawarkan diagnostik/CAT pengulangan dari bank belajar yang ditandai non-fresh.

## Target vs realisasi

- Minimum learning beta (330): belum tercapai (197/330)
- Penuh 45 hari (1.430): belum tercapai — jangan klaim full_45_day_ready.

## Status review

- Modul 110: approved via ai_assisted review — bukti: cek silang extractor kunci vs pembahasan 65/65 konsisten, argmax rubrik TKP vs pembahasan 45/45 konsisten, gate struktural 110/110. Review manusia oleh pemilik tetap dianjurkan sebelum disebut final.
- Generator TIU 87: approved via deterministic_solver — kunci dihitung solver independen; analitis diverifikasi unik via enumerasi permutasi.
