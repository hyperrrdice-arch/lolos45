# PROGRESS — Lolos45

Sumber requirement utama: `docs/PRD.md` (PRD Lolos45 v1.0, 1 Desember 2026).
Aturan: status hanya `not_started` / `in_progress` / `blocked` / `done`. Tidak ada angka yang diklaim tanpa bukti perintah/berkas.

## Milestone

| Milestone | Status | Bukti / catatan |
|---|---|---|
| M0 Foundation / research | done | Regulasi terverifikasi dari PDF resmi JDIH (di bawah). Repo `~/workspace/lolos45`, commit awal `1d66594`. |
| M1 Learning core | done | Domain murni + API + UI: onboarding, Today/planner, latihan, review, jurnal kesalahan. 26 unit + 6 integrasi lulus. |
| M2 CAT and baseline | done | Diagnostik 110 (30/35/45) dari bank belajar terverifikasi via smoke HTTP; CAT fresh menolak dengan defisit eksplisit sampai holdout cukup (perilaku sesuai PRD §4.4/C07). |
| M3 Adaptive coach | done | Mastery v1, prioritas topik + reason code, jadwal review [1,3,7,14,30], planner 45 hari deterministik — teruji unit. |
| M4 LLM and knowledge | done (jalur lokal) | Adapter OpenAI-compatible + RAG FTS5 + fallback lokal terverifikasi via smoke (tutor mengutip chunk aturan resmi). Smoke provider nyata: belum (menunggu kredensial pemilik). |
| M5 Content scale-up | in_progress | Bank approved terukur **1.098 soal** (learning TWK 266/TIU 324/TKP 293; holdout TWK 60/TIU 65/TKP 90). Target learning beta 330 **tercapai**; target penuh 1.430 belum tercapai. Review substantif JalurASN selesai 2026-12-01: 901/1.024 approved → **CAT fresh terbuka** (defisit 0; pool holdout = 1 set penuh terjamin, bottleneck TIU). |
| M6 Release | in_progress | Build produksi lulus, backup/restore terverifikasi, CI ditulis, E2E Playwright 2/2 lulus + 7 screenshot asli. **Docker build PERTAMA berhasil + DEPLOY LIVE di VPS Sydney (95.111.219.93) 2026-12-01**: image `lolos45:local`, container `lolos45-app` di 127.0.0.1:3000, DB produksi ter-seed 1.098 approved + 21 pelajaran, Caddy block `lolos45.mhmdarandi.biz.id` aktif. Sisa: DNS A record oleh pemilik + pembuatan akun admin oleh pemilik + verifikasi sertifikat HTTPS sesudah DNS. |

**Tingkat rilis saat ini: `learning_beta`** (bukan `full_45_day_ready`).

## Verifikasi regulasi R1 — KepmenPANRB 674/2026 (2026-12-01)

- Landing JDIH dibuka: judul resmi "Mekanisme Seleksi Pengadaan Pegawai Negeri Sipil dan Nilai Ambang Batas Seleksi Kompetensi Dasar Tahun Anggaran 2026", status Berlaku, penandatangan Rini Widyantini.
- PDF resmi diunduh dari `https://data-jdih.menpan.go.id/dokumen/2026kepmenpanrb674.pdf` — HTTP 200, 308.192 byte, 24 halaman, SHA256 `fd9ae6ee6a8fcab0fe4bbb77f8d938030536ed90024a4fce358502e744ec7081`. Teks diekstrak dengan `pdftotext -layout` (1.079 baris) dan dibaca per halaman 14–24.
- Isi dokumen bertanda tangan "Ditetapkan di Jakarta, pada tanggal 20 November 2026" (hlm. 5, 22, 24). Metadata landing JDIH mencantumkan Tanggal Penetapan 2026-11-19 — perbedaan ini dicatat apa adanya; tanggal pada dokumen (20 Nov) yang dipakai PRD.
- Terverifikasi persis (Lampiran I F hlm. 15–19, Lampiran II hlm. 23–24): taksonomi 21 leaf; 110 soal (30/35/45); durasi 100 menit (130 disabilitas sensorik netra); skor TWK/TIU 5/0, TKP 1–5/kosong 0; maks 150/175/225 = 550; ambang umum 65/80/166; cum laude/diaspora ≥311 + TIU ≥85; disabilitas/Papua ≥286 + TIU ≥60; atlet = nilai terendah kelompoknya; SKB maks 3× kebutuhan.

## Data — hasil terukur

- **Modul pemilik (D6)**: ekstraktor `scripts/data/extract_modul.py` mem-parse 110/110 soal, 65 kunci, 45 rubrik, 110 pembahasan dengan **0 masalah**: kunci tabel vs huruf pembahasan konsisten 65/65; argmax rubrik TKP vs pembahasan konsisten 45/45; rubrik semua permutasi 1..5. Status: approved, reviewMethod `ai_assisted` (bukti tercatat di tabel reviews + laporan bank), split learning (bukan holdout).
- **Generator TIU (lolos45-original)**: 87 soal dari 10 generator deterministik (rasio, persen, deret, kerja bersama, diskon, silogisme, induktif, analitis terverifikasi unik via enumerasi permutasi, figural serial/analogi/matriks). Split: 58 learning, 29 holdout. reviewMethod `deterministic_solver`.
- `npm run data:validate`: 197 total, 197 valid, 0 masalah (termasuk 0 duplikat eksak; regresi hash figural diperbaiki & dikunci tes).
- **JalurASN — review substantif SELESAI 2026-12-01** (izin pemilik "Gas, review JalurASN buat holdout"): seluruh 1.024 soal dibaca dan dinilai per soal; verdict tercatat di `scripts/review/verdicts.jsonl` (satu baris per soal, alasan penolakan spesifik), diterapkan ke DB oleh `scripts/review/apply-verdicts.ts` (pola yang sama dengan PATCH admin review + satu baris `reviews` per soal, reviewer_type `ai`, reviewMethod `ai_assisted`). Hasil: **901 approved, 123 rejected** — TWK 296/296 lolos (kunci diverifikasi terhadap pengetahuan pengecek; holdout 60, learning 236); TKP 338/450 lolos (112 ditolak: rubrik menempatkan pelanggaran aturan/tindakan pasif/pengalihan tanggung jawab di skor 4, atau rubrik bertentangan dengan pembahasan soal sendiri; holdout 90, learning 248); TIU 267/278 lolos (semua dipecahkan ulang; 11 ditolak: 8 stimulus figural tidak ada di data teks, 2 kunci analitis tidak unik, 1 pola tidak terverifikasi; holdout 36, learning 231). Soal approved diekspor ke `data/approved/jalurasn-questions.jsonl`; seed DB baru terverifikasi mereproduksi persis 1.098 approved + 901 baris reviews. Laporan: `reports/bank-quality.json/.md`. **Defisit CAT fresh sekarang 0** — terverifikasi live: POST CAT fresh → attempt 110 soal, freshness `fresh` (sebelumnya 422). Pool holdout 215 soal = 1 set CAT segar penuh terjamin (TIU bottleneck 65/35); cadangan target PRD 770 belum tercapai.
- Laporan lengkap: `reports/bank-quality.json/.md`.

## Pengujian — hasil terukur (2026-12-01)

- `npm run lint`: 0 error, 0 warning. `npm run typecheck`: bersih.
- `npm test`: 26 unit lulus. `npm run test:integration`: 6 lulus (suite integrasi men-seed subset Modul+generator saja, jadi ekspektasi defisit C07 {30/6/45} di sana tetap sah untuk subset itu; DB aplikasi penuh kini defisit 0 — diverifikasi live, lihat bagian Data).
- Sesudah review JalurASN: `npm run data:validate` atas `data/approved/*.jsonl` = **1.098 total, 1.098 valid, 0 masalah**.
- `npm run build`: berhasil (Next 15.5.9, 29 halaman/route).
- Smoke HTTP terhadap server produksi lokal: login/profil/Today/diagnostik/simpan/submit/hasil/tutor/progres semua sesuai kontrak; DTO soal aktif terbukti tanpa kunci.
- `npm run backup` + `restore:verify`: checksum cocok, integrity ok (O01).
- Playwright E2E **lulus 2/2** (mobile + desktop) 2026-12-01 dan 7 screenshot aplikasi asli tersimpan di `docs/screenshots/` — detail & catatan lingkungan (unduh Chromium manual lewat proxy, `--no-sandbox` lokal) di `docs/QA.md`.
- Belum dijalankan: build image Docker (tidak ada Docker di VM).

## Blocker

### B1 — JalurASN: TERSELESAIKAN 2026-12-01 ±14:47 WIB (izin pemilik)
Pemilik menyetujui pemrosesan file JSON data saja (read-only, tanpa menjalankan kode repo). Audit penuh + konversi + impor selesai hari yang sama: **1.024 soal masuk DB sebagai needs_review/unreviewed** (bukan approved). Detail audit terukur (bias posisi kunci, eksklusi auxiliary 55, duplikat 17, korban gate 4, rubrik TKP valid 450/450) ada di `docs/DATA_SOURCE_AUDIT.md` baris D1 dan manifes. **Tindak lanjut selesai 2026-12-01 ±15:00 WIB** (izin pemilik "Gas, review JalurASN buat holdout"): review substantif per soal tuntas — 901 approved (186 ditunjuk holdout), 123 rejected beralasan; CAT fresh terbuka. Detail di bagian Data di atas.

### B1-arsip — Riwayat flag keamanan runtime (2026-12-01)
Hasil clone repo `https://github.com/RokiFauziErenJaegar/jalurasn` kena flag *execution-risk* oleh runtime. Konsekuensinya: saya dilarang menjalankan, menyalin, memindahkan, atau memproses isi clone itu (termasuk parsing massal file JSON-nya dan perintah git di dalamnya) tanpa persetujuan eksplisit pemilik. Yang sudah sempat terbaca lewat *plain file viewing* (tanpa menjalankan apa pun):
- `LICENSE` ada di repo: MIT License, Copyright (c) 2026 Roki Fauzi — teks MIT standar.
- Ada 10 berkas `src/data/soal/paket-01..10.json` (±65–79 KB per berkas).
- Contoh format paket-01 terbaca: `{id, kat, sub, q, o:{A..E}, k, p}` — kunci tunggal untuk contoh TWK yang terlihat; format TKP (bobot 1–5?) belum terverifikasi karena belum boleh memproses.
- README mengklaim 1.100 soal / 10 paket try out dan menyatakan soal dibuat mandiri; klaim ini **belum** diverifikasi hitungannya.
Status sumber: `permission_needed`. Pertanyaan persetujuan sudah disampaikan ke pemilik di chat 2026-12-01 ±14:08 WIB; menunggu jawaban.

## Brief Implementasi v1.1 (diterima 2026-12-03)

Basis: `994afcf` · Branch: `feat/lolos45-v1-1`

- **F0 Baseline — lulus.** Checkout bersih di 994afcf (sama dengan commit audit brief), branch kerja dibuat. Baseline: Node v24.22.1, unit 26/26, integrasi 6/6. Bank: 1.098 approved (belajar 883, cadangan 215: TWK 60/TIU 65/TKP 90).
- **F1 Tampilan — lulus (lokal).** Patch lampiran brief (`lolos45-frontend.patch`, 12 file) diterapkan bersih setelah izin eksplisit pemilik: token navy/teal/paper di globals.css, Icon.tsx baru, AppShell, login, onboarding, Hari Ini, lobi+runner CAT, hasil, pengaturan, manifest. Verifikasi pada build yang sama: lint bersih, typecheck bersih, unit 26/26, integrasi 6/6, build produksi lulus, E2E Playwright 2/2, 7 screenshot diperbarui di `docs/screenshots/` (desain baru terverifikasi visual). Belum deploy ke produksi — menunggu F2 agar satu rilis gabungan.
- **F3 P1 Alur Belajar — lulus (lokal, 2026-12-03).** Satu service ketersediaan CAT segar per akun (`availability.ts`, berbasis famili belum terekspos) kini dipakai lobi CAT, planner, dan pembuatan CAT — angka tidak bisa lagi berbeda antar pintu. Pembuatan CAT/diagnostik: sesi aktif lewat tenggat difinalisasi dulu, yang berjalan dikembalikan (tidak menumpuk). Ikatan tugas→attempt: `planTaskId` pada POST /attempts — server membaca topik+target dari tugas akun itu sendiri, klik ulang membuka attempt yang sama, finalisasi ≥1 jawaban menandai tugas selesai tepat sekali, sesi nol jawaban mengembalikan tugas ke pending; Hari Ini memulai sesi dari tugasnya (tombol Mulai/Lanjutkan sesi). Antrean review disatukan (`dueReviewSelection`): /reviews/due, sesi review, dan hitungan stats memakai seleksi yang sama (revisi aktif layak, holdout hanya bila sudah terekspos, soal di attempt aktif dikeluarkan, urutan due terlama dulu). Planner: anggaran <100 menit tidak lagi menjanjikan diagnostik/CAT 100 menit; `rebuildPlan` memakai sisa anggaran murni (anggaran habis = tanpa tugas baru). Migrasi 003 menambah `question_families.package_id` (fondasi F4). Uji penerimaan ALR-01..04 lulus sebagai uji integrasi di atas bank penuh: baseline 60/65/90 famili = 1 paket → sesudah 1 CAT 30/30/45 dengan defisit TIU 5 di service maupun error pembuatan; suite: unit 41/41, integrasi 20/20, build + E2E 2/2 hijau.
- **F2 P0 Ketepatan — lulus DAN SUDAH RILIS ke produksi 2026-12-03 ±06:15 WIB (gabungan F1+F2).** Cutover mengikuti brief: 0 attempt aktif saat pergantian; image lama ditag `lolos45:pre-v11`; backup produksi terverifikasi dulu (checksum ok, integrity ok, counts 1 user/1.098 soal/23 attempt/2 plan; salinan di host `/opt/lolos45/backups-pre-v11/`); audit dependensi di host target Node 22: awal 5 temuan (1 critical next, high drizzle/postcss/sharp/zod) → next 15.5.29 + drizzle dihapus (tidak pernah dipakai) + sharp 0.35.6 menutup critical dan 2 high; sisa 3 temuan (next moderate, postcss high, zod high) perbaikannya major (Next 16 / Zod 4) → dicatat sebagai pekerjaan migrasi mayor terpisah di bawah. Image baru `94769277` melayani container; healthz HTTPS `migrations: 2`; `data:apply-corrections` di DB produksi: 19 revisi 2 terbit, **4 dari 23 attempt nyata pemilik memakai revisi cacat dan kini berpenanda kualitas** (skor asal dipertahankan); integrity ok; halaman login 200. Uji login-salah via HTTPS belum terverifikasi (permintaan persetujuan runtime kedaluwarsa) — jalur auth tercakup uji integrasi/E2E dan tidak berubah dari rilis sebelumnya selain validasi profil. Semua klaim audit diverifikasi ke kode dulu, lalu diperbaiki per irisan berkommit: (S1) generator — persen diganti parameter eksak, kerja-bersama pasangan eksak, kunci rotasi analogi-005 dihitung dari tabel arah; tepat 19 ID berubah, sisanya identik byte; uji solver independen 120 seed/tipe + regresi 19 contoh (15/15). (S2) migrasi 002 (`payload_hash`, `defective_revisions`) + skrip `data:apply-corrections` idempoten — terverifikasi di salinan DB: 19 koreksi terbit sebagai revisi 2, larian ulang 0 perubahan, attempt pemakai revisi cacat ter-flag. (S3) `getItem` membaca revisi tercatat attempt (HSL-01 lulus); mastery menyaring pengamatan revisi cacat; readiness mengecualikan attempt berpenanda (riwayat tetap memuatnya). (S4) kontrak simpan: requestId terikat hash isi (isi/posisi berbeda → 409), kolom tak dikirim dipertahankan, null eksplisit mengosongkan, respons memuat nilai terkonfirmasi; Runner memakai antrean per posisi (niat terbaru menang, retry requestId sama, status Menyimpan/Tersimpan/Belum tersimpan + Coba lagi, peringatan sebelum keluar, flush + hitung kosong sebelum submit) — CAT-02/CAT-03 lulus sebagai uji integrasi, CAT-01 tercakup oleh desain antrean + E2E. (S5) skala hasil dari sesi: API hasil memuat `maxTotal`/`maxBySection`/`thresholdApplicable` (terverifikasi HTTP: drill 10 soal → 50, ambang null), label Nonstandar, daftar koreksi menaut ke `?soal=N`. (S6) DTO Pengaturan dipindah ke service tervalidasi: hanya 6 kolom tulis, tanggal kalender nyata, ujian ≥ mulai, plafon seksi 150/175/225 — SET-01/02 lulus. Suite akhir F2: unit 41/41, integrasi 13/13, lint+typecheck bersih, build lulus, E2E 2/2 (spec disesuaikan menerima dialog konfirmasi submit), `data:validate` 1.098 soal 0 masalah. Koreksi juga diterapkan ke DB dev lokal (19 revisi 2; 5 attempt uji ter-flag). **Belum:** `npm audit` tidak dapat dijalankan dari VM ini (endpoint audit ditolak kebijakan registry terkelola, 403) — audit dependensi produksi dijalankan di host target Node 22 saat cutover rilis; rilis produksi F1+F2 menunggu langkah itu.
- **F3 P1 Alur belajar — belum.** Stok CAT per akun (famili+paparan), ikatan tugas→attempt, antrean review konsisten, anggaran planner.
- **F4/F5 — belum.** Tiga paket CAT privat independen; program penuh PRD.

## Keputusan teknis

- Versi: registry dicek 2026-12-01; dipilih kombinasi stabil teruji **Next 15.5.9, React 19, TypeScript 5.9, Zod 3.25, Vitest 3, Tailwind 4, better-sqlite3** (lockfile = bukti final). TS 7/Next 16 tersedia tetapi belum teruji untuk proyek ini.
- Tanpa Drizzle (migrasi SQL eksplisit), scrypt untuk kata sandi — alasan di `docs/ARCHITECTURE.md`.
- Akun dev lokal di DB pengembangan: login `adminlolos` (dibuat untuk smoke test; DB lokal tidak di-commit). Pemilik membuat akun sendiri via `npm run admin:create`.

## Next action (prioritas)

1. **F3 P1** — stok CAT per akun, ikatan tugas→attempt, review konsisten, anggaran planner. Lalu F4 (tiga paket CAT privat) dan F5 (program penuh).
2. Migrasi mayor dependensi (di luar rilis F2): Next 16 + Zod 4 untuk menutup sisa 3 temuan audit produksi (next moderate, postcss high, zod high).
3. Perbanyak holdout menuju cadangan PRD 770 soal (bagian dari F4/F5) — jalur sah: pulihkan manual 4 soal ejaan JalurASN yang gugur gate, tulis soal orisinal baru, atau audit sumber D7 (belajar-cpns) seperti D1.
4. Review manusia oleh pemilik atas sampel soal approved (Modul 110 + JalurASN 901 saat ini `ai_assisted`).
5. ~~Deploy + DNS + akun admin~~ — selesai 2026-12-01: situs publik live di https://lolos45.mhmdarandi.biz.id, akun admin pemilik aktif, repo publik `hyperrrdice-arch/lolos45`.
