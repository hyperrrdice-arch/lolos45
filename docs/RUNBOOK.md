# RUNBOOK — Lolos45

## Start/stop (lokal)

```bash
npm run build && npm run start    # produksi, port 3000
# Docker: docker compose up -d / docker compose down
```

Health check: `GET /api/v1/healthz` → `{"ok":true,"migrations":1}`.

## Akun

- Buat akun pemilik/admin: `npm run admin:create` (interaktif; tidak ada password default; tidak ada pendaftaran publik).
- Login gagal 5 kali mengunci kombinasi login+IP selama 15 menit (throttle in-memory; restart proses mereset kunci).

## Backup & restore

```bash
npm run backup                              # -> data/backups/<timestamp>/ (DB + manifest SHA256 + salinan data/approved, manifests, licenses, migrations)
npm run restore:verify -- data/backups/<timestamp>   # verifikasi checksum + integrity_check + hitungan tabel inti di mode read-only
```

Restore manual: hentikan aplikasi, salin `lolos45.sqlite` dari backup ke path `DATABASE_PATH`, jalankan `npm run db:migrate`, mulai aplikasi, cek `/api/v1/healthz` dan satu halaman hasil lama. Retensi cadangan adalah keputusan pemilik (PRD: jangan hapus backup terakhir yang terverifikasi).

## Mengaktifkan tutor AI (opsional)

Isi di `.env` server (jangan pernah di klien/repo):

```
LLM_ENABLED=true
LLM_BASE_URL=https://<provider-resmi>/v1
LLM_API_KEY=<kunci>
LLM_MODEL=<model>
```

Tanpa itu, tutor menjawab dari pembahasan terverifikasi dan materi pelajaran (mode lokal). Batas bawaan: 40 permintaan/hari, 100.000 token/hari per akun.

## Impor soal baru

1. Siapkan JSONL format question.v1 (lihat `data/fixtures/questions.jsonl`).
2. `npm run data:import -- --source <id> --input <file> --dry-run` → periksa hitungan valid/duplikat/konflik.
3. Tanpa `--dry-run` untuk commit sebagai draft; atau lewat panel Admin → Bank Soal (preview → commit).
4. Tinjau per soal di panel admin sebelum approve. Soal TWK/TKP tidak boleh di-approve massal.

## Troubleshooting

- `INSUFFICIENT_FRESH_BANK` saat CAT: memang disengaja — holdout belum cukup; lihat defisit per seksi di respons/panel CAT. Tambah soal holdout orisinal, jangan memindahkan soal yang sudah pernah dilihat pemilik.
- Attempt CAT aktif menggantung: satu CAT aktif per akun dikembalikan apa adanya oleh API; selesaikan atau tunggu deadline (finalisasi otomatis saat akses berikutnya).
- Database terkunci: pastikan hanya satu proses aplikasi berjalan; WAL + busy_timeout sudah aktif.
- Lupa kata sandi: tidak ada reset mandiri di MVP; pemilik server dapat membuat akun baru via `admin:create` atau mengganti hash langsung di DB dengan skrip scrypt yang sama.
