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

## SKB-09 — viewport, keyboard, status & pemulihan (Brief Upgrade SKB; 2026-12-04, lokal, branch `feat/lolos45-skb-09`)

Kriteria brief: "Pengisian, fokus, status jawaban, empty state dan pemulihan dapat dipakai" pada 360/390/1280 px, keyboard, dan loading error. Metode: Playwright atas build produksi lokal + DB fixture dev; pengukuran DOM (scrollWidth, kotak elemen, label terasosiasi, gaya outline terhitung), simulasi jaringan (GET ditunda, PUT diabort/409), dan checklist visual dari screenshot. Bukti: `docs/screenshots/skb09-*.png`; detail naratif di docs/PROGRESS.md.

| Butir | Hasil | Bukti ringkas |
|---|---|---|
| Viewport 360/390/1280 — 10 halaman (Hari Ini, target, /skb, materi, runner SKB, hasil, progres, admin SKB, /cat, runner SKD) | **Lulus** — 30/30 kombinasi tanpa overflow horizontal / elemen menonjol | Pengukuran DOM per halaman × lebar di harness audit + ditegakkan otomatis di `tests/e2e/skb-a11y.spec.ts` |
| Navigator soal runner SKB di layar sempit | **Cacat ditemukan → diperbaiki** — strip nomor terjepit satu kolom (nav 528px @360) menjadi baris penuh sendiri (<sm); sesudah: 196px @360 | `src/components/SkbRunner.tsx`; screenshot `skb09-runner-360.png`; assertion tinggi nav <260px @360 di spec |
| Form berlabel | **Lulus** — 0 kontrol tanpa label terasosiasi di semua halaman bermuatan form (login, target, admin SKB, runner) | Pemindaian `labels`/`aria-label`/`aria-labelledby`/`<label>` pembungkus per halaman |
| Keyboard — urutan Tab & fokus terlihat | **Lulus** — urutan logis (skip-link → navigasi → konten), fokus tidak hilang di tengah urutan, tanpa jebakan; outline `solid 3px` terukur di semua pemberhentian (1280 & 390) | Rekaman urutan fokus per halaman; `outlineStyle` terhitung |
| Keyboard — pengisian | **Lulus** — target SKB dipilih penuh via keyboard (Tab → radio → panah → Tab → Enter); runner SKB: panah memindah jawaban → Tersimpan, submit via Enter; runner SKD: opsi via Tab + Space (`aria-checked=true`) | Uji otomatis keyboard di spec SKB-09 (mobile+desktop) |
| Status jawaban & simpan | **Lulus** — chip status SKB `role="status"` (Menyimpan/Tersimpan/Belum tersimpan), status per soal pada aria-label tombol navigator; SKD `role="status"`/`role="alert"` + progress berlabel | Inspeksi DOM + transisi status teramati saat uji pemulihan |
| Loading | **Lulus** — "Memuat sesi…" tampil selama GET attempt ditunda 3 dtk, sesi termuat sesudahnya | Simulasi jeda rute di uji otomatis |
| Error & pemulihan | **Lulus** — PUT diabort dan konflik 409 → "Belum tersimpan" + **Coba lagi** → pulih ke "Tersimpan" (runner SKB); pola sama terverifikasi di runner SKD | Simulasi rute di uji otomatis + screenshot `skb09-gagal-simpan.png` |
| Empty state | **Lulus** — topik stok 0 di 3 lebar; akun tanpa target: "Belum pilih target" + tautan resmi (/skb), "Belum diukur" (/skb/progres) di 390 & 1280 | Screenshot `skb09-kosong-390.png`; catatan: akun segar melewati setup rencana satu kali dulu (gerbang onboarding yang sama dengan SKD) |

Suite akhir: lint bersih · typecheck bersih · unit 45/45 · integrasi 45/45 · build lulus · E2E **20/20** (6 lama + 14 SKB-09). Spec SKB-09 memakai akun admin khusus (`a11y09`, env `E2E_A11Y_LOGIN`/`E2E_A11Y_PASSWORD`) agar status target tidak bertabrakan antar-spec saat berjalan paralel.

Sisa jujur SKB-09: dialog kirim memakai `window.confirm` native (keyboard-operable di browser nyata; di E2E diterima via handler dialog); opsi runner SKD terjangkau Tab+Space/Enter tetapi tanpa pola panah radiogroup (komponen SKD, di luar lingkup perbaikan); kolom "Alasan keputusan" admin SKB menyempit di 360px (kosmetik, tetap berlabel & terjangkau); perangkat fisik dan screen reader tetap belum diuji (lihat bawah).

## Belum terverifikasi (jujur)

- **Playwright E2E**: **LULUS 2026-12-01** — `npx playwright test` 2/2 proyek (mobile Pixel 7 + desktop) hijau setelah persetujuan pemilik untuk mengunduh Chromium. Catatan lingkungan VM: pengunduh bawaan Playwright gagal lewat proxy egress, jadi berkas Chrome for Testing 159.0.8154.6 diunduh manual via `curl -L` dari `cdn.playwright.dev/builds/cft/...` lalu ditempatkan di `~/.cache/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-linux64/` (jangan ekstrak di `/tmp` — tmpfs 512MB penuh). Tes dijalankan dengan `playwright.local.config.ts` (tidak di-commit; menambah `--no-sandbox` karena VM berjalan sebagai root). Satu perbaikan spec: locator teks tutor dibuat eksak karena banner "Tutor AI tidak aktif" ikut cocok dengan regex lama (strict-mode violation; perilaku aplikasi benar).
- **Docker image build**: **BERHASIL 2026-12-01 di VPS Sydney** (Docker 29.10.1) — image `lolos45:local` ter-build penuh (multi-stage, standalone), container jalan sebagai user non-root `lolos`, healthz OK. Satu perbaikan nyata dari build pertama: stage runner kini menyalin `src/` + `tsconfig.json` karena skrip data/admin/backup (tsx) mengimpor source `src/` — tanpa itu `data:seed-approved` gagal MODULE_NOT_FOUND di dalam container. Deploy: `docker compose` di `/opt/lolos45`, volume `lolos45-data`, bind 127.0.0.1:3000 di belakang Caddy.
- **Screenshot UI**: **SELESAI 2026-12-01** — 7 tangkapan layar dari aplikasi asli di `docs/screenshots/` (Today desktop+mobile, latihan, CAT, runner CAT mode telaah, hasil, review mobile), dibuat oleh `scripts/qa/screenshots.mjs`.
- **Perangkat fisik & screen reader**: belum diuji; UI memakai label ARIA, fokus terlihat, dan target sentuh standar sebagai mitigasi awal.
- **Provider LLM nyata**: belum ada kredensial pemilik; adapter diuji hanya pada jalur nonaktif/fallback. Smoke test provider menunggu `LLM_*` diisi pemilik.
- **X02 konflik dua tab**: logika revisi optimistis teruji di tingkat layanan (409 + muat ulang), belum diuji lewat dua browser.

## Cacat P0 terbuka

Tidak ada cacat P0 yang diketahui pada ruang lingkup learning_beta. Keterbatasan utama adalah inventaris: holdout TWK/TKP kosong sehingga CAT fresh dan metrik kesiapan penuh belum dapat berjalan — ditampilkan transparan di aplikasi, bukan ditutupi.
