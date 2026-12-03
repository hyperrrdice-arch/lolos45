# Lolos45

Aplikasi belajar pribadi SKD CPNS 2026 berbasis PRD Lolos45 v1.0 dan aturan resmi **KepmenPANRB 674/2026** (terverifikasi dari PDF JDIH Kementerian PANRB, SHA256 `fd9ae6ee…7081`).

Satu akun privat, mobile-first, PWA. Seluruh fungsi belajar inti — diagnostik, latihan adaptif, CAT, pengulangan terjadwal, jurnal kesalahan, progres, dan pembahasan terverifikasi — **berfungsi tanpa API LLM**. Tutor AI bersifat opsional dan berdasar sumber (RAG FTS5 + sitasi).

## Status rilis jujur

**learning_beta.** Bank terverifikasi saat ini **197 soal** (learning: TWK 30, TIU 93, TKP 45; holdout: TIU 29). CAT standar *fresh* belum dapat dijalankan karena holdout belum cukup (defisit TWK 30, TIU 6, TKP 45) — aplikasi menampilkan defisit ini apa adanya dan menawarkan diagnostik/CAT pengulangan yang ditandai non-fresh. Lihat `reports/bank-quality.md` dan `docs/PROGRESS.md`.

## Menjalankan lokal

```bash
npm ci
cp .env.example .env   # sesuaikan APP_ORIGIN & SESSION_SECRET
npm run db:migrate
npm run data:seed-approved   # memuat bank approved + 21 pelajaran + profil aturan
npm run admin:create         # buat akun pemilik (interaktif, tanpa password default)
npm run build && npm run start   # http://localhost:3000
```

Pengembangan: `npm run dev`.

## Perintah data

```bash
npm run data:validate        # gate struktural question.v1 untuk data/approved
npm run data:extract-modul   # ekstraksi Modul PDF pemilik -> JSONL (dengan cek silang kunci)
npm run data:generate        # generator TIU deterministik (solver independen)
npm run data:import -- --source <id> --input <file> --dry-run
npm run data:report          # reports/bank-quality.json/.md dari DB aktif
npm run backup               # VACUUM INTO + manifest checksum
npm run restore:verify -- <dir-backup>
```

## Tes

```bash
npm run lint && npm run typecheck
npm test                     # unit (domain murni)
npm run test:integration     # layanan di DB sementara
npm run test:e2e             # Playwright (butuh browser terpasang & server berjalan)
```

## Docker

```bash
cp .env.example .env
docker compose up -d --build   # bind 127.0.0.1:3000, volume lolos45-data di /data
```

Catatan: Dockerfile ditulis dan di-review, tetapi **build image belum diverifikasi di VM pengembangan ini** (Docker tidak tersedia di host). Verifikasi pertama dilakukan di host tujuan.

## Dokumen

- `docs/PRD.md` — requirement utama
- `docs/PROGRESS.md` — status milestone + bukti
- `docs/DATA_SOURCE_AUDIT.md` — audit semua sumber data & lisensi
- `docs/ARCHITECTURE.md` — arsitektur & keputusan
- `docs/RUNBOOK.md` — operasi, backup, pemulihan, troubleshooting
- `docs/QA.md` — cakupan tes & hasil
- `docs/SKB_CONTRIBUTING.md` — panduan kontributor menambah track SKB per jabatan (dossier, registry sumber, impor → review → approve)
- `reports/bank-quality.md` — kualitas bank soal terukur
