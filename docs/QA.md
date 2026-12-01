# QA — Lolos45

Hasil per 2026-12-01 (bukti perintah di docs/PROGRESS.md).

## Otomatis

| Lapisan | Cakupan | Hasil |
|---|---|---|
| Unit (Vitest) | S01–S09 scoring & ambang (550 maks, kosong 0, batas tepat 65/80/166, total tinggi seksi gagal, TKP bobot 1 vs kosong, batas khusus 311/85 & 286/60, atlet unknown, kunci terikat ID stabil); L01–L07 mastery/prioritas/planner/review; D01–D06 validasi & dedup (termasuk regresi hash figural) | 26 lulus |
| Integrasi (Vitest, DB temp + bank asli) | Seed 197 soal; CAT fresh ditolak dengan defisit eksplisit {TWK 30, TIU 6, TKP 45}; practice simpan idempoten + cek mengunci + submit idempoten; diagnostik komposisi 30/35/45 & skor kosong 0; kunci tidak bocor di DTO aktif; tutor offline fallback; impor ulang idempoten | 6 lulus |
| Validasi data | `data:validate` atas 197 soal approved (gate struktural 100%) + cek silang extractor Modul (kunci↔pembahasan 65/65, rubrik argmax↔pembahasan 45/45) | 0 masalah |
| Lint / Typecheck | ESLint (0 error, 0 warning) · `tsc --noEmit` bersih | lulus |
| Build | `next build` produksi berhasil (29 halaman/route) | lulus |
| Smoke HTTP (server produksi lokal) | login salah 401 generik; login benar; profil; Today hari ke-1; diagnostik 110 + deadline; simpan jawaban; submit skor 5 untuk 1 benar; label hasil benar; CAT fresh 422 defisit; tutor lokal mengutip chunk aturan; progres pool sesuai laporan | lulus |
| Backup (O01) | `backup` → `restore:verify`: checksum cocok, integrity_check ok, hitungan tabel sesuai | lulus |

## Belum terverifikasi (jujur)

- **Playwright E2E**: spesifikasi ditulis (`tests/e2e/flow.spec.ts`), tetapi unduhan browser Chromium di VM ini membutuhkan persetujuan yang belum diberikan (approval timeout) — E2E belum dijalankan. Alur yang sama sudah diverifikasi di tingkat API/HTTP dan integrasi layanan.
- **Docker image build**: Docker tidak tersedia di VM pengembangan; Dockerfile/compose belum di-build. Verifikasi pertama di host tujuan.
- **Screenshot UI**: belum dibuat (bergantung browser yang sama).
- **Perangkat fisik & screen reader**: belum diuji; UI memakai label ARIA, fokus terlihat, dan target sentuh standar sebagai mitigasi awal.
- **Provider LLM nyata**: belum ada kredensial pemilik; adapter diuji hanya pada jalur nonaktif/fallback. Smoke test provider menunggu `LLM_*` diisi pemilik.
- **X02 konflik dua tab**: logika revisi optimistis teruji di tingkat layanan (409 + muat ulang), belum diuji lewat dua browser.

## Cacat P0 terbuka

Tidak ada cacat P0 yang diketahui pada ruang lingkup learning_beta. Keterbatasan utama adalah inventaris: holdout TWK/TKP kosong sehingga CAT fresh dan metrik kesiapan penuh belum dapat berjalan — ditampilkan transparan di aplikasi, bukan ditutupi.
