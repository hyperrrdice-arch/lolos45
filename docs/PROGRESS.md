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
| M5 Content scale-up | in_progress | Bank approved terukur **197 soal** (learning TWK 30/TIU 93/TKP 45; holdout TIU 29). JalurASN selesai diaudit | M5 Content scale-up | in_progress | Bank approved terukur **197 soal** (learning TWK 30/TIU 93/TKP 45; holdout TIU 29). Target learning beta 330 belum tercapai; target penuh 1.430 jauh belum tercapai. Holdout TWK/TKP = 0 → CAT fresh belum bisa jalan. JalurASN `blocked` (B1). | diimpor: 1.024 soal `needs_review` menunggu review substantif. Target learning beta 330 (approved) belum tercapai; holdout TWK/TKP approved = 0 → CAT fresh belum bisa jalan. |
| M6 Release | in_progress | Build produksi lulus, backup/restore terverifikasi, Docker/compose/CI ditulis. Belum: build image Docker (host tak punya Docker), E2E Playwright (unduh browser butuh persetujuan — timeout), screenshot, deploy publik (menunggu keputusan & kredensial pemilik). |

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
- Laporan lengkap: `reports/bank-quality.json/.md`. Defisit CAT fresh: TWK 30, TIU 6, TKP 45.

## Pengujian — hasil terukur (2026-12-01)

- `npm run lint`: 0 error, 0 warning. `npm run typecheck`: bersih.
- `npm test`: 26 unit lulus. `npm run test:integration`: 6 lulus.
- `npm run build`: berhasil (Next 15.5.9, 29 halaman/route).
- Smoke HTTP terhadap server produksi lokal: login/profil/Today/diagnostik/simpan/submit/hasil/tutor/progres semua sesuai kontrak; DTO soal aktif terbukti tanpa kunci.
- `npm run backup` + `restore:verify`: checksum cocok, integrity ok (O01).
- Belum dijalankan: Playwright E2E (browser belum terunduh — persetujuan timeout), build image Docker (tidak ada Docker di VM), screenshot.

## Blocker

### B1 — JalurASN: TERSELESAIKAN 2026-12-01 ±14:47 WIB (izin pemilik)
Pemilik menyetujui pemrosesan file JSON data saja (read-only, tanpa menjalankan kode repo). Audit penuh + konversi + impor selesai hari yang sama: **1.024 soal masuk DB sebagai needs_review/unreviewed** (bukan approved). Detail audit terukur (bias posisi kunci, eksklusi auxiliary 55, duplikat 17, korban gate 4, rubrik TKP valid 450/450) ada di `docs/DATA_SOURCE_AUDIT.md` baris D1 dan manifes. Langkah berikutnya yang sah: review substantif per soal di panel admin (atau pass review AI-assisted terdokumentasi seperti Modul) sebelum ada yang naik approved; soal JalurASN yang lolos review dapat ditunjuk sebagai holdout TWK/TKP untuk membuka CAT fresh.

### B1-arsip — Riwayat flag keamanan runtime (2026-12-01)
Hasil clone repo `https://github.com/RokiFauziErenJaegar/jalurasn` kena flag *execution-risk* oleh runtime. Konsekuensinya: saya dilarang menjalankan, menyalin, memindahkan, atau memproses isi clone itu (termasuk parsing massal file JSON-nya dan perintah git di dalamnya) tanpa persetujuan eksplisit pemilik. Yang sudah sempat terbaca lewat *plain file viewing* (tanpa menjalankan apa pun):
- `LICENSE` ada di repo: MIT License, Copyright (c) 2026 Roki Fauzi — teks MIT standar.
- Ada 10 berkas `src/data/soal/paket-01..10.json` (±65–79 KB per berkas).
- Contoh format paket-01 terbaca: `{id, kat, sub, q, o:{A..E}, k, p}` — kunci tunggal untuk contoh TWK yang terlihat; format TKP (bobot 1–5?) belum terverifikasi karena belum boleh memproses.
- README mengklaim 1.100 soal / 10 paket try out dan menyatakan soal dibuat mandiri; klaim ini **belum** diverifikasi hitungannya.
Status sumber: `permission_needed`. Pertanyaan persetujuan sudah disampaikan ke pemilik di chat 2026-12-01 ±14:08 WIB; menunggu jawaban.

## Keputusan teknis

- Versi: registry dicek 2026-12-01; dipilih kombinasi stabil teruji **Next 15.5.9, React 19, TypeScript 5.9, Zod 3.25, Vitest 3, Tailwind 4, better-sqlite3** (lockfile = bukti final). TS 7/Next 16 tersedia tetapi belum teruji untuk proyek ini.
- Tanpa Drizzle (migrasi SQL eksplisit), scrypt untuk kata sandi — alasan di `docs/ARCHITECTURE.md`.
- Akun dev lokal di DB pengembangan: login `adminlolos` (dibuat untuk smoke test; DB lokal tidak di-commit). Pemilik membuat akun sendiri via `npm run admin:create`.

## Next action (prioritas)

1. Review substantif soal JalurASN (1.024 needs_review) — prioritas TWK/TKP untuk ditunjuk holdout agar CAT fresh terbuka; review bisa dibantu pass AI-assisted terdokumentasi seperti Modul, keputusan akhir tetap tercatat per batch.
2. Tulis soal orisinal TWK/TKP untuk holdout (minimal 30 TWK + 45 TKP + 6 TIU lagi) agar CAT fresh pertama bisa jalan; jangan pernah memakai set Modul sebagai holdout.
3. Di host tujuan: build image Docker, jalankan E2E Playwright, ambil screenshot, putuskan deploy (domain/TLS milik pemilik).
