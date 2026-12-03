# Berkontribusi Track SKB Baru — Panduan Kontributor

Dokumen ini menjelaskan cara menambah **track SKB untuk jabatan tertentu**
ke Lolos45 dari nol sampai tayang: dossier target, register sumber, penulisan
soal, lalu alur resmi **impor → review → approve**. Jalur yang sama dipakai
tim inti saat membangun track **SKB Umum (Pengayaan)** di fase F2 — bedanya,
track jabatan menuntut bukti kisi-kisi dan klasifikasi format untuk jabatan
itu sendiri.

Prinsip yang tidak bisa ditawar (dari Brief Upgrade SKB):

- **Tidak ada klaim tanpa bukti.** Keberadaan jabatan, cakupan materi, dan
  klasifikasi format CAT adalah tiga klaim terpisah; masing-masing butuh
  sumbernya sendiri.
- **Hak pakai menentukan tindakan.** Sumber `reference_only` hanya boleh
  ditautkan dan dijadikan dasar konsep. Teks soal/materi selalu **ditulis
  orisinal**, kecuali sumbernya `redistributable`/`private_import` dan
  lisensinya terdokumentasi.
- **Status tidak pernah datang dari berkas.** Soal hasil impor selalu masuk
  `needs_review`. Hanya keputusan review yang tercatat di `skb_reviews` yang
  dapat menyetujui, menolak, atau mengarantina soal.
- **Label jujur.** Track tanpa bukti kisi-kisi resmi wajib berlabel
  **Pengayaan** dan tidak boleh menyajikan "simulasi resmi".

## 1. Dossier target (bukti tiga klaim)

Sebelum menulis soal, susun dossier jabatan target:

| Klaim | Bukti yang dicari | Contoh sumber |
| --- | --- | --- |
| Jabatan ada pada pengadaan tahun berjalan | Pengumuman formasi (nomor dokumen, tanggal, URL, halaman/baris jabatan) | SSCASN BKN, portal instansi |
| Cakupan materi/kompetensi jabatan | Kisi-kisi/materi pokok resmi, standar kompetensi JF, atau pedoman instansi pembina | BKN/PANRB, JDIH instansi pembina |
| Klasifikasi format CAT (80/100 soal, durasi) | Ketentuan resmi yang menyebut klasifikasi jabatan (dominan hitungan atau bukan) | KepmenPANRB tahun berjalan, pedoman instansi |

Identitas target = kombinasi **tahun pengadaan + instansi + nama jabatan
resmi + jenjang** (+ pembeda: kode formasi/unit penempatan/pendidikan bila
dokumen membedakannya). Simpan hanya metadata publik — jangan pernah memuat
NIK, kata sandi SSCASN, atau data peserta.

Bila hanya dokumen tahun sebelumnya yang ditemukan, catat sebagai
**pembanding historis** (`validityStatus: "historical"`), jangan dijadikan
dasar kunci. Bila klasifikasi format belum terbukti, track tetap boleh tayang
sebagai latihan berlabel jelas — tanpa simulasi penuh.

## 2. Register sumber

Semua sumber dicatat dulu di registry sebelum dirujuk soal mana pun.
Formatnya satu JSON per baris mengikuti `SkbSourceSchema`
(`src/domain/skb/source.ts`). Contoh lengkap ada di
`data/skb/templates/sources.example.jsonl`; registry nyata track umum ada di
`data/skb/manifests/sources.jsonl`.

Field wajib diisi dengan sadar:

- `id` — stabil, huruf kecil, unik (dipakai `sourceRefs` soal).
- `title`, `publisher`, `docNumber`, `url` — identitas dokumen persis.
- `accessedAt` — tanggal Anda benar-benar membuka sumbernya.
- `version` — versi/tanggal penetapan/SHA berkas bila disimpan.
- `locator` — lokasi persis yang membuktikan klaim (pasal/halaman/butir).
- `claimScope` — klaim apa saja yang didukung sumber ini.
- `scope` — tahun/instansi/jabatan/jenjang yang dicakup.
- `validityStatus` — `current` | `historical` | `superseded` | `unknown`.
- `licenseStatus` — `reference_only` | `private_import` | `redistributable`
  | `unknown` | `rejected`, plus `licenseEvidence` (alasan/izinnya) dan
  `attribution`.
- `reviewer` — siapa yang memeriksa entri ini.

Sinkronkan registry ke basis data lewat panel admin
(`/admin/skb/bank-soal`, formulir sumber) atau service `syncSkbSources`.
Impor soal akan **menolak** rujukan ke sumber yang tidak terdaftar, dan
memberi status `license_unclear` untuk sumber `unknown`/`rejected`.

> Konten berbayar, konten yang harus login, "bocoran", dan rekonstruksi soal
> ujian dari ingatan **tidak boleh** menjadi sumber. Cari alternatif terbuka
> atau tulis soal orisinal dari konsep sumber resmi.

## 3. Menulis soal (`skb-question.v1`)

Satu baris JSON per soal. Skema ditegakkan `SkbQuestionSchema`
(`src/domain/skb/question.ts`) dan contoh valid ada di
`data/skb/templates/questions.example.jsonl`.

Aturan penulisan:

1. Satu soal mengukur **satu indikator utama**; ikat ke `topicId` dan
   `indicatorId` yang terdaftar pada revisi track Anda.
2. Lima opsi setara bentuk, **satu kunci**, `rationales` berisi alasan kunci
   **dan** alasan setiap pengecoh (pengecoh yang baik mencerminkan kesalahan
   paham yang nyata), plus `explanation` yang dapat diverifikasi ke
   `sourceRefs` (id sumber + locator pasal/halaman).
3. `origin`: `original` (ditulis sendiri), `licensed_import` (dari sumber
   berizin — wajib ada rujukan `redistributable`/`private_import`), atau
   `fixture` (khusus pengujian, tidak untuk bank tayang).
4. **Famili**: soal dengan struktur penyelesaian sama = satu famili
   (`familyId`). Variasi angka/nama/urutan opsi tidak menambah famili.
   Duplikat dihitung dari fingerprint stem + multiset opsi; struktur sama
   dengan kunci berbeda ditandai **konflik** dan wajib ditinjau manual.
5. Pisahkan famili **latihan** (`split: learning`) dari **cadangan simulasi**
   (`split: simulation`) sejak awal. Split ditetapkan saat preview impor
   (parameter `?split=`), bukan dari berkas soal.
6. Jangan sisipkan field `status`/`approved` pada berkas — mesin impor akan
   mengabaikannya dan mencatat peringatan; status hanya lahir dari review.
7. Batch kecil (5–10 soal), lalu verifikasi independen: kerjakan soal tanpa
   melihat kunci, atau gunakan perhitungan eksak untuk soal hitung. Karantina
   bila jawaban ganda, kunci berbeda, atau konteks belum cukup.

## 4. Alur impor → review → approve

1. **Siapkan track** (admin/pengelola): buat baris `skb_tracks`,
   `skb_track_revisions` (status `published`; `verification_status` hanya
   boleh `verified` bila dossier tiga klaim lengkap — termasuk
   `question_count` dan `duration_seconds` untuk simulasi), `skb_topics`,
   dan `skb_indicators`. Contoh paket track JSON:
   `data/skb/tracks/skb-umum.track.json`.
2. **Preview** di `/admin/skb/bank-soal` (atau `POST
   /api/v1/admin/skb/imports/preview?split=learning`): setiap baris mendapat
   status `accepted` / `rejected` / `duplicate` / `conflict` /
   `license_unclear` dengan alasan konkret. Preview tersimpan 24 jam bersama
   hash manifest-nya.
3. **Commit** (hanya admin pemilik preview): mesin memvalidasi ulang payload
   tersimpan secara transaksional. Baris diterima masuk sebagai
   `needs_review`; impor ulang berkas yang sama menghasilkan duplikat dan
   **tidak menaikkan stok**.
4. **Review** di antrean panel admin: putuskan `approved` / `quarantined` /
   `rejected` dengan metode dan alasan; identitas reviewer diambil dari sesi
   admin dan tercatat di `skb_reviews`. Soal `approved` langsung layak masuk
   sesi latihan; karantina mengeluarkannya dari sesi baru tanpa mengubah
   riwayat sesi lama (sesi selalu membaca revisi yang tercatat saat dibuat).
5. **Revisi soal** yang sudah tayang tidak dilakukan lewat impor ulang —
   gunakan penerbitan revisi (`publishSkbRevision`) agar pointer revisi
   aktif berubah atomik dan sesi lama tetap membaca revisi asalnya.
6. Pantau **laporan kualitas** di panel yang sama: hitungan per status,
   famili layak per topik & split, total baris impor, dan kondisi perhatian
   (soal approved yang merujuk sumber historis — kunci perlu dicek ulang).

Konten `private_import` tidak masuk repo/image: ikuti pola jalur runtime
privat SKD (`npm run data:import-private -- <direktori-di-luar-repo>`) dan
proses yang setara untuk SKB di instance yang diizinkan pemiliknya.

## 5. Menjalankan pengujian terkait

```bash
npm run lint
npm run typecheck
npm test                                   # unit
npm run test:integration                   # termasuk skb, skb-import, skb-umum
npm run build
npm run test:e2e                           # butuh server dev + seed (lihat tests/e2e)
```

Seed yang relevan:

```bash
SKB_FIXTURE_SEED=1 npm run data:seed-skb-fixture   # fixture sintetis (tes/dev saja)
npm run data:seed-skb-umum                          # track SKB Umum (Pengayaan)
```

Uji penerimaan yang wajib tetap hijau untuk perubahan SKB: SKB-01 s.d.
SKB-08 dan SKB-10 (lihat tabel pada brief dan `tests/integration/skb*.test.ts`).
Kasus SKB-04 (sumber historis, hak belum jelas, duplikat, konflik kunci,
berkas valid, impor ulang, field `approved` masukan) tercakup di
`tests/integration/skb-import.test.ts` — jalankan sebelum mengajukan
perubahan pada mesin impor.

## 6. Checklist pengajuan track baru

- [ ] Dossier tiga klaim tercatat, termasuk yang **belum** terbukti.
- [ ] Semua sumber masuk registry dengan status hak pakai + bukti izin.
- [ ] Materi per topik mengikuti struktur pelajaran (tujuan terukur, satu
      kompetensi utama, penjelasan orisinal, contoh/kasus, kesalahan umum,
      rangkuman, tautan latihan, sumber sampai pasal/halaman).
- [ ] Soal lolos preview tanpa `rejected`/`conflict`/`license_unclear` yang
      belum diselesaikan; jumlah famili aktual per topik dilaporkan apa
      adanya (bukan target yang dibulatkan).
- [ ] Keputusan review tercatat dengan reviewer, metode, dan alasan.
- [ ] Label cakupan benar: `Kisi-kisi resmi` hanya bila terbukti;
      selain itu `Rujukan teknis`, `Referensi historis`, atau `Pengayaan`.
- [ ] Seluruh suite pengujian hijau.
