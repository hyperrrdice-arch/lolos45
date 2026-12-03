# SKB — Pemetaan F0 (Brief Upgrade SKB, 2026-12-04)

Dokumen ini adalah bukti keluar fase **F0 · Pemetaan** dari Brief Upgrade SKB
(`~/workspace/lolos45-handoff-skb/lolos45-brief-skb-muse.md`). F1 dikerjakan
sesudah dokumen ini tercatat. Semua konten F1 memakai **fixture sintetis**;
jabatan pilot belum dipilih pemilik (lihat Dossier target).

## Keadaan awal repo (terverifikasi 2026-12-04)

- `git status`: bersih. HEAD awal `8fc0dd0` di branch `feat/lolos45-v1-1`
  (hasil Brief v1.1 F0–F5, sudah rilis produksi). Branch kerja SKB:
  **`feat/lolos45-skb`** dibuat dari head itu.
- Migrasi terakhir terpakai: `003_packages.sql` (001_init, 002_v11,
  003_packages). Brief mencontohkan `002_skb.sql` karena basis kajiannya
  commit lama `994afcf`; **koreksi: migrasi SKB = `004_skb.sql`** (aditif,
  idempoten, data SKD lama utuh).
- Node lokal v24.22.1 (CI/Docker baseline Node 22).

### Baseline suite SKD sebelum perubahan SKB (2026-12-04, branch baru, kode identik 8fc0dd0)

| Perintah | Hasil |
| --- | --- |
| `npm test` (unit) | **41/41 lulus** (3 berkas) |
| `npm run test:integration` | **23/23 lulus** (4 berkas: flow, v11, f3, f4) |
| `npm run lint` | bersih (0 error/warning) |
| `npm run typecheck` | bersih |
| `npm run build` | lulus |

Regresi apa pun terhadap angka ini sesudah perubahan SKB = F1 gagal.

## Sumber aturan 2026 (yang dipakai F1)

| Klaim | Sumber | Status bukti |
| --- | --- | --- |
| Integrasi nilai resmi SKD 40% + SKB 60%; SKB maks 3× kebutuhan | KepmenPANRB 674/2026, Lampiran I G | **Terverifikasi langsung** dari PDF JDIH resmi pada verifikasi SKD 2026-12-01 (SHA256 `fd9ae6ee…7081`; catatan di PROGRESS.md bagian riset regulasi). Konsisten dengan brief. |
| CAT SKB 90 menit; 120 menit bagi disabilitas sensorik netra (kebutuhan khusus) | Brief SKB mengutip KepmenPANRB 674/2026 Lampiran I G + PermenPANRB 18/2026 Pasal 29–33 | Klaim brief, konsisten dengan struktur Lampiran I yang sudah diverifikasi untuk SKD. PermenPANRB 18/2026 **belum diverifikasi ulang secara independen di F0** — dicatat apa adanya; tidak ada perilaku produk F1 yang bergantung pada pasal itu selain label sumber. |
| Jabatan dominan hitungan: 80 soal; lainnya 100 soal; benar 5, salah/kosong 0; maks 400/500 | Brief SKB (aturan 2026) | Klaim brief. Di F1 hanya dipakai pada **profil fixture sintetis terverifikasi-sintetis**; profil jabatan nyata menunggu bukti klasifikasi di F2/F3. |
| PermenPANRB 18/2026 mencabut PermenPANRB 6/2024 | Brief SKB | Klaim brief; dicatat, tidak dipakai sebagai dasar perilaku F1. |
| Materi per jabatan disusun instansi pembina JF / instansi teknis | Brief SKB | Prinsip pemilihan konten F2; F1 tidak memilih konten nyata. |

Produk F1 hanya menampilkan **hasil latihan per mode** (skor mentah), sesuai
batas rilis brief: pemodelan hasil resmi, peringkat, dan prediksi kelulusan
berada di luar rilis belajar ini.

## Rencana perubahan repo (F1)

Aditif; tidak mengubah perilaku SKD. Pola yang dipakai ulang (bukan dibangun
ulang): wrapper DB + migrasi SQL eksplisit (`src/server/db/db.ts`), auth sesi
(`src/server/auth/session.ts`), pola error terstruktur (`src/server/api.ts`:
401 tanpa sesi, 403 origin/peran tidak sah, 404 untuk objek milik akun lain),
dan **save-contract F2 v1.1** di `src/server/services/attempts.ts`
(requestId terikat hash payload → replay isi berbeda = 409 REQUEST_ID_REUSED;
expectedRevision → 409 dengan keadaan kanonik; retry identik idempoten).

| Berkas/rute baru | Isi |
| --- | --- |
| `src/db/migrations/004_skb.sql` | Kelompok tabel brief: `skb_targets`, `skb_tracks`, `skb_track_revisions`, `skb_topics`, `skb_indicators`, `skb_sources`, `skb_lessons`, `skb_lesson_revisions`, `skb_question_families`, `skb_questions`, `skb_question_revisions`, `skb_question_options`, `skb_reviews`, `skb_import_runs` (tabel saja di F1), `skb_attempts`, `skb_attempt_items`, `skb_responses`, `skb_response_events`, `skb_exposures`. |
| `src/domain/skb/` | Tipe domain SKB + skema Zod `skb-question.v1` + fixture sintetis (track, topik, pelajaran, soal) yang dipakai loader seed dan pengujian. |
| `src/server/services/skb.ts` | Service target/track/topik/pelajaran, seleksi soal, attempt SKB (latihan + simulasi fixture), simpan idempoten, finalisasi sekali, progres. |
| `scripts/data/seed-skb-fixture.ts` (`npm run data:seed-skb-fixture`) | Seed fixture ke DB aktif; fixture **ditolak di luar** `NODE_ENV=test/development` atau tanpa flag eksplisit — tidak masuk data produksi. |
| `src/app/api/v1/skb/...` | Namespace kontrak brief: `target` (GET/PATCH), `tracks/[id]/topics`, `lessons/[slug]`, `attempts` (POST/GET), `attempts/[id]` (GET), `attempts/[id]/items/[position]` (GET/PUT), `attempts/[id]/submit` (POST), `attempts/[id]/result` (GET), `progress` (GET). Payload sesi `Cache-Control: no-store`. |
| `src/app/(app)/skb/...` | Halaman `/skb`, `/skb/target`, `/skb/materi/[slug]`, `/skb/latihan/[id]` (runner), `/skb/hasil/[id]`, `/skb/progres`. |
| `src/components/SkbRunner.tsx` | Runner latihan/simulasi: status simpan Menyimpan/Tersimpan/Belum tersimpan, navigasi, timer hanya mode bertimer, submit dengan hitung kosong. |
| `src/components/AppShell.tsx` | Tambah tautan SKB (grup tersendiri, ikon `target` baru di `Icon.tsx`). |
| `tests/integration/skb.test.ts`, `tests/unit/skb.test.ts`, `tests/e2e/skb.spec.ts` | Kasus SKB-01, 02, 03, 05 (bagian fixture), 06, 07, 08, 10 (bagian migrasi). |

Di luar F1 (tertahan, dicatat jujur): mesin impor penuh + registry admin
`/admin/skb/bank-soal` (F2), riset & konten jabatan nyata (F2, menunggu
pemilihan pemilik), simulasi profil jabatan terverifikasi (F3), tutor SKB
(ditunda oleh brief sampai pemisahan korpus terbukti; korpus/rute tutor SKD
**tidak disentuh**).

## Dossier target

**Jabatan pilot BELUM dipilih pemilik.** Pemilik memutuskan 2026-12-04:
"Gas F0+F1 dulu, jabatan nyusul." Karena itu:

- Tidak ada jabatan, instansi, tahun pengadaan, atau jenjang nyata yang
  diklaim atau diriset di F0/F1.
- **F2 tertahan** sampai pemilik menunjuk jabatan pilot. Metadata yang akan
  dibutuhkan saat itu (per brief §Identitas dan bukti): tahun pengadaan,
  instansi, nama jabatan resmi, jenjang, dan pembeda (kode formasi/unit
  penempatan/pendidikan) bila dokumen membedakannya.
- Bukti tiga klaim (keberadaan jabatan, cakupan materi, klasifikasi format
  CAT) akan dicatat terpisah per target di F2.

### Pembaruan F2 (2026-12-04): keputusan pemilik menyimpang dari brief

Pemilik memutuskan pada 2026-12-04 01:23 WIB — **final, menggantikan pilot
satu jabatan di atas**:

1. **Track "SKB Umum" berlabel Pengayaan** menjadi konten pilot F2: materi +
   latihan kompetensi lintas jabatan, seluruhnya **orisinal/redistributable**,
   dilabeli Pengayaan di data dan UI, **bukan** kisi-kisi resmi jabatan atau
   instansi mana pun. Track ini `unverified` dan **tanpa simulasi resmi**
   (format 80/100 tidak terverifikasi untuk siapa pun); yang tersedia hanya
   latihan dan latihan bertimer berlabel latihan.
2. **Framework kontributor dibangun penuh** (mesin impor/registry/review +
   `docs/SKB_CONTRIBUTING.md`) agar kontributor open-source dapat menambah
   track jabatan mereka sendiri lewat proses dossier yang sama. Alasan
   pemilik: Lolos45 ditujukan sebagai bahan belajar publik (repo sudah
   publik).

Konsekuensi yang dicatat jujur:

- Dossier tiga klaim untuk jabatan tertentu **tidak** dibuat di F2 — tidak
  ada jabatan yang diklaim. Riset F2 adalah riset sumber umum lintas jabatan
  (lihat log riset F2 di PROGRESS.md dan registry
  `data/skb/manifests/sources.jsonl`).
- Blueprint track umum: 5 topik pengayaan (BerAKHLAK, Pelayanan Publik,
  Etika/Integritas/Disiplin, Manajemen ASN & Sistem Merit, CAT & Tahapan
  Seleksi), satu materi per topik, 50 soal latihan approved (10 per topik,
  famili unik, split learning) — seluruhnya masuk lewat jalur resmi
  registry → impor → review → approve dengan status review tercatat sebagai
  review internal agent, bukan reviewer manusia eksternal.
- Track jabatan spesifik tetap mungkin di masa depan lewat framework
  kontributor; simulasi penuh (F3) tetap hanya untuk profil terverifikasi.

## Log riset awal (kerangka register sumber brief)

Format per brief §Penelusuran: kueri/keputusan dicatat; registry berkas
`data/skb/manifests/sources.jsonl` dibuat di F2 bersama konten nyata. Untuk
F0 hanya entri aturan 2026; **tidak ada riset jabatan**.

| Tanggal | Kueri / domain dicek | Keputusan |
| --- | --- | --- |
| 2026-12-01 | PDF resmi KepmenPANRB 674/2026 dari `data-jdih.menpan.go.id` (diunduh & dibaca penuh untuk SKD; Lampiran I G memuat integrasi SKD 40%/SKB 60% dan SKB maks 3× kebutuhan) | Dipakai sebagai sumber aturan integrasi; konsisten dengan brief SKB. |
| 2026-12-04 | — (tanpa pencarian web baru) | PermenPANRB 18/2026 dan angka format CAT SKB (90/120 menit; 80/100 soal; 5/0) diterima sebagai **klaim brief** untuk F1 fixture; verifikasi independen dijadwalkan bersama riset target di F2, bukan diklaim sudah terbukti di sini. |
| 2026-12-04 | — | Riset jabatan: **tidak dilakukan** — jabatan pilot belum dipilih pemilik. |
