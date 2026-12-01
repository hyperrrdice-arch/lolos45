# PROGRESS — Lolos45

Sumber requirement utama: `docs/PRD.md` (PRD Lolos45 v1.0, 1 Desember 2026).
Aturan: status hanya `not_started` / `in_progress` / `blocked` / `done`. Tidak ada angka yang diklaim tanpa bukti perintah/berkas.

## Milestone

| Milestone | Status | Bukti / catatan |
|---|---|---|
| M0 Foundation / research | in_progress | Regulasi terverifikasi dari PDF resmi JDIH (lihat di bawah). Repo diinisialisasi di `~/workspace/lolos45`. |
| M1 Learning core | not_started | |
| M2 CAT and baseline | not_started | |
| M3 Adaptive coach | not_started | |
| M4 LLM and knowledge | not_started | |
| M5 Content scale-up | not_started | Sebagian riset sumber selesai; ingestion JalurASN `blocked` (lihat Blocker B1). |
| M6 Release | not_started | |

## Verifikasi regulasi R1 — KepmenPANRB 674/2026 (2026-12-01)

- Landing JDIH dibuka: judul resmi "Mekanisme Seleksi Pengadaan Pegawai Negeri Sipil dan Nilai Ambang Batas Seleksi Kompetensi Dasar Tahun Anggaran 2026", status Berlaku, penandatangan Rini Widyantini.
- PDF resmi diunduh dari `https://data-jdih.menpan.go.id/dokumen/2026kepmenpanrb674.pdf` — HTTP 200, 308.192 byte, 24 halaman, SHA256 `fd9ae6ee6a8fcab0fe4bbb77f8d938030536ed90024a4fce358502e744ec7081`. Teks diekstrak dengan `pdftotext -layout` (1.079 baris) dan dibaca per halaman 14–24.
- Isi dokumen bertanda tangan "Ditetapkan di Jakarta, pada tanggal 20 November 2026" (hlm. 5, 22, 24). Metadata landing JDIH mencantumkan Tanggal Penetapan 2026-11-19 — perbedaan ini dicatat apa adanya; tanggal pada dokumen (20 Nov) yang dipakai PRD.
- Terverifikasi persis (Lampiran I F hlm. 15–19, Lampiran II hlm. 23–24):
  - Taksonomi 21 leaf: TWK nasionalisme, integritas, bela negara, empat konsensus kebangsaan (Pancasila/UUD 1945/NKRI/Bhinneka Tunggal Ika), Bahasa Indonesia; TIU silogisme, penalaran induktif, analitis, berhitung, deret angka, perbandingan kuantitatif, soal cerita, figural serial, figural analogi, penalaran matriks; TKP pelayanan publik, jejaring kerja, sosial budaya, adaptasi TIK, profesionalisme, anti radikalisme.
  - Jumlah soal 110 = TWK 30 + TIU 35 + TKP 45. Durasi 100 menit; 130 menit bagi pelamar penyandang disabilitas sensorik netra pada kebutuhan khusus disabilitas.
  - Skor: TWK/TIU benar 5, salah/kosong 0; TKP tiap jawaban 1–5, kosong 0. Maksimum 150/175/225, total 550.
  - Ambang umum: TWK 65, TIU 80, TKP 166 (per subtes, bukan total pengganti).
  - Khusus: cum laude & diaspora total ≥311 dan TIU ≥85; disabilitas & putra/putri Papua total ≥286 dan TIU ≥60; olahragawan berprestasi berdasarkan nilai terendah pelamar pada kebutuhan tersebut (tidak dapat dihitung lokal).
  - SKB: peserta paling banyak 3× kebutuhan jabatan setelah memenuhi ambang dan berperingkat terbaik.

## Audit Modul PDF pemilik (D6)

- Berkas: `Modul_CPNS_2026_45_Hari__1__0_thck.pdf`, 204 KB, SHA256 `4f656cc3e8d083cfe36b1203a36e7aea4fb84349294763723c72bcbb20a22b1c`. Diekstrak `pdftotext -layout` → 2.348 baris, 47 halaman menurut penomoran modul.
- Isi terukur dari teks: program 45 hari, materi TWK/TIU/TKP, **simulasi 110 soal** (TWK 1–30, TIU 31–65, TKP 66–110), kunci TWK/TIU (tabel Bagian 10), **rubrik TKP lengkap 45 soal × nilai A–E** (semua baris terbaca), dan pembahasan per soal 1–110 dengan label topik.
- Label pembahasan memetakan bersih ke 21 leaf PRD (TWK: Nasionalisme/Integritas/Bela negara/Pancasila/UUD/NKRI/Bhinneka/Sejarah→konsensus/Bahasa; TIU: Silogisme/Induktif/Analitis/Berhitung/Deret/Kuantitatif→perbandingan/Soal cerita/Figural serial/analogi/matriks; TKP: enam label persis leaf TKP).
- Modul menyatakan sendiri: bukan dokumen resmi pemerintah; soal orisinal, bukan bocoran BKN; rubrik TKP adalah rubrik latihan buatan, bukan bobot resmi; tingkat kesulitan belum dikalibrasi.
- Keputusan: sumber `owner_supplied`, boleh dipakai lokal atas otorisasi pemilik. Status awal semua soal `needs_review` sampai lolos gate struktural + cek konsistensi kunci↔pembahasan. **Tidak dipakai sebagai holdout** (pemilik sudah dapat mempelajarinya — risiko kebocoran holdout per PRD §5.2.6).

## Blocker

### B1 — Ingestion JalurASN terblokir flag keamanan runtime (2026-12-01)
Hasil clone repo `https://github.com/RokiFauziErenJaegar/jalurasn` kena flag *execution-risk* oleh runtime. Konsekuensinya: saya dilarang menjalankan, menyalin, memindahkan, atau memproses isi clone itu (termasuk parsing massal file JSON-nya dan perintah git di dalamnya) tanpa persetujuan eksplisit pemilik. Yang sudah sempat terbaca lewat *plain file viewing* (tanpa menjalankan apa pun) sebelum/sesuai izin baca teks:
- `LICENSE` ada di repo: MIT License, Copyright (c) 2026 Roki Fauzi — teks MIT standar.
- Ada 10 berkas `src/data/soal/paket-01..10.json` (±65–79 KB per berkas).
- Contoh format paket-01 terbaca: `{id, kat, sub, q, o:{A..E}, k, p}` — kunci tunggal untuk contoh TWK yang terlihat; format TKP (bobot 1–5?) belum terverifikasi karena belum boleh memproses.
- README mengklaim 1.100 soal / 10 paket try out dan menyatakan soal dibuat mandiri; klaim ini **belum** diverifikasi hitungannya.
Status sumber: `permission_needed` (bukan `approved_for_ingest`). Menunggu keputusan pemilik: boleh/tidak memproses **hanya file data JSON** JalurASN secara read-only (tanpa menjalankan kode repo apa pun).

## Keputusan teknis awal

- Versi registry dicek 2026-12-01 (`npm view`): next 16.4.6, react seri 19 terbaru, typescript 7.0.2, zod 4.x, vitest 5.x tersedia. Dipilih kombinasi stabil yang kompatibilitasnya terbukti untuk menghindari risiko TS 7 / Next 16 yang belum teruji di proyek ini: **Next 15.5.x, React 19, TypeScript 5.9, Zod 3.25, Vitest 3, Tailwind CSS 4, better-sqlite3, Drizzle ORM**. Lockfile akan menjadi bukti versi final.
- Bahasa UI: Bahasa Indonesia natural. Zona waktu default `Asia/Jakarta`.

## Next action

1. Tunggu keputusan pemilik soal B1 (JalurASN) — pekerjaan lain tetap jalan.
2. Scaffold aplikasi + domain murni (scoring/profil/taksonomi) + tes S01–S09.
3. Pipeline ingestion: parser Modul PDF (sumber owner) + validator question.v1 + dedup.
