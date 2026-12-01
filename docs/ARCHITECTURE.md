# ARCHITECTURE — Lolos45

## Ringkasan

Next.js 15 (App Router, TypeScript strict) satu proses Node, SQLite file (better-sqlite3, WAL, foreign keys, busy_timeout 5000) dengan migrasi SQL berversi di `src/db/migrations/`. Tanpa Redis, tanpa vector DB, tanpa layanan eksternal wajib. LLM opsional lewat satu adapter OpenAI-compatible server-side.

## Lapisan

- `src/domain/` — logika murni tanpa I/O: taksonomi 21 topik & profil aturan 674/2026 (`exam/`), scoring, mastery/prioritas, planner 45 hari, jadwal review, dedup, RNG ber-seed. Unit test mencakup cabang-cabang kritisnya.
- `src/server/` — auth (scrypt + sesi opaque ter-hash), db, services (attempts, plans, stats, importer, tutor, questions), retrieval FTS5, adapter LLM, helper API (kontrak error seragam + cek origin CSRF).
- `src/app/` — halaman (route group `(app)` di belakang login+onboarding) dan API `/api/v1/*`.
- `scripts/` — CLI: migrate, admin:create, data (discover/extract/generate/import/validate/report/seed), backup, restore:verify.

## Keputusan yang menyimpang dari default PRD (dengan alasan)

1. **Hash kata sandi scrypt** (bawaan Node) alih-alih Argon2id — PRD membolehkan salah satu; menghindari dependensi native tambahan.
2. **Tanpa Drizzle ORM**: migrasi SQL eksplisit + query prepared lewat better-sqlite3. Untuk aplikasi satu pengguna, SQL yang dapat diaudit langsung lebih sederhana dan transparan; skema tetap persis §7 PRD. (Paket drizzle tidak dipakai.)
3. **Versi pin stabil**: Next 15.5.9 / React 19 / TS 5.9 / Zod 3.25 / Vitest 3 — registry menyediakan versi lebih baru (Next 16, TS 7) yang belum teruji kompatibilitasnya untuk proyek ini pada 2026-12-01.
4. **Status Modul 110 = approved via review AI-assisted terdokumentasi**, bukan human review: bukti cek silang otomatis (kunci↔pembahasan 65/65, argmax rubrik↔pembahasan 45/45, gate struktural 110/110) dicatat di tabel `reviews` dan laporan bank. Pemilik tetap dianjurkan meninjau manual; panel admin dapat mengkarantina soal kapan pun.

## Invariant keamanan data ujian

- Snapshot penilaian per attempt_item disimpan server-only; DTO soal aktif tidak memuat kunci/bobot/rasional (diuji di integrasi & smoke HTTP).
- Skor selalu dihitung server dari snapshot; klien tidak pernah mengirim skor.
- Deadline ditegakkan server; submit idempoten; simpan jawaban memakai token idempotensi + revisi optimistis.
- Holdout tidak pernah masuk pencarian/pelajaran/tutor: chunk FTS hanya dari pelajaran dan dokumen aturan; selector latihan hanya split learning.
- Soal yang dilaporkan pengguna langsung dikarantina dari seleksi berikutnya sampai admin meninjau.

## Data

Pipeline: sumber → manifes (`data/manifests/sources.jsonl`) → adapter → validasi question.v1 → dedup (hash eksak order-insensitif + near-dup trigram untuk review) → draft/needs_review → review → approved → split learning/holdout per famili. Impor idempoten berdasar ID soal.
