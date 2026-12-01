# DATA_SOURCE_AUDIT — Lolos45

Tanggal audit awal: 2026-12-01 (UTC retrieval dicatat per sumber). Aturan PRD §5: tidak ada sumber berstatus tidak jelas yang ditandai approved. Hitungan terukur dipisahkan dari klaim.

| ID | Sumber | Akses | Lisensi / izin | Klaim | Terukur | Keputusan | Alasan |
|---|---|---|---|---|---|---|---|
| R1 | KepmenPANRB 674/2026 — JDIH PANRB (landing + PDF resmi) | 2026-12-01, HTTP 200 | Dokumen regulasi resmi; dipakai sebagai acuan aturan, bukan bank soal | — | PDF 24 hlm, SHA256 `fd9ae6ee…7081`; taksonomi, jumlah soal, skor, ambang terverifikasi per halaman (lihat PROGRESS.md) | approved_for_ingest (sebagai profil aturan saja) | Sumber primer resmi. |
| D1 | github.com/RokiFauziErenJaegar/jalurasn | Clone 2026-12-01 kena flag keamanan runtime | LICENSE terbaca via plain view: MIT, (c) 2026 Roki Fauzi. README: soal diklaim dibuat mandiri, gratis dipakai | 1.100 soal, 10 paket JSON | Belum terukur — pemrosesan terblokir (Blocker B1 di PROGRESS.md). Sempat terlihat: 10 berkas paket ±65–79 KB; format `{id,kat,sub,q,o,k,p}` pada sampel TWK | permission_needed | Flag keamanan melarang memproses isi clone tanpa persetujuan eksplisit pemilik. Kualitas soal, format TKP, duplikasi, dan kesesuaian kisi 2026 belum diaudit. |
| D2 | cat.bkn.go.id + /simulasi | Dirujuk PRD; tidak di-scrape | Tidak ada izin reuse soal | Soal dummy simulasi | Tidak diambil | reference_only | Antarmuka resmi untuk familiarisasi; bukan bank soal yang boleh dipanen. |
| D3 | formasicpns.id/alat/latihan-soal | Dirujuk PRD | Izin reuse tidak terkonfirmasi | 305 soal | Tidak diambil | reference_only | Tanpa lisensi/izin tertulis, hanya referensi celah topik. |
| D4 | softwarehub.web.id/latihan-soal-cpns | Pencarian web 2026-12-01 mengonfirmasi halaman latihan 110 soal/sesi ada | Izin reuse tidak terkonfirmasi | 660 soal (klaim PRD) | Tidak diambil | reference_only | Sama seperti D3. |
| D5 | app.jadiasn.id/soal-cpns | Dirujuk PRD | Proprietary | — | Tidak diambil | rejected (untuk ingestion) | Produk komersial; tanpa otorisasi tidak diimpor/di-scrape. |
| D6 | Modul_CPNS_2026_45_Hari.pdf (milik pemilik) | Diberikan pemilik 2026-12-01 | Otorisasi pemilik untuk proyek pribadinya; modul menyatakan soal orisinal buatannya/sumber independen, bukan dokumen resmi | 110 soal simulasi + pembahasan | Terukur dari ekstraksi teks: 110 soal (30/35/45), kunci TWK/TIU lengkap, rubrik TKP 45×5 lengkap, pembahasan 1–110 berlabel topik yang memetakan ke 21 leaf | approved_for_ingest (lokal, status awal needs_review; BUKAN holdout) | Lihat audit di PROGRESS.md. Rubrik TKP = rubrik latihan, wajib dilabeli sebagai latihan. |
| D7 | github.com/chndrwali/belajar-cpns | Halaman GitHub dibaca 2026-12-01 (tanpa clone) | GitHub mencantumkan MIT License; README menyatakan soal dibuat sendiri, bukan soal resmi BKN | 150 soal kuis (10/bab × 15 bab) + tryout 110 soal | Belum terukur — data belum diambil. Catatan kualitas dari README sendiri: passing grade yang dipakai acuan 2024 (bukan 2026), dan soal kuis/tryout "di-generate dari skrip /tmp/gen_cpns.py (bukan bagian repo)" → provenance generasi tidak dapat direproduksi dari repo | reference_only (kandidat; perlu audit data sebelum keputusan) | Lisensi terlihat jelas, tetapi provenance generator tidak tersedia dan acuan aturan lama; jangan impor sebelum file datanya diaudit seperti D1. |
| D8 | Hugging Face Datasets / Kaggle — pencarian "CPNS SKD TWK TIU TKP dataset" | Pencarian web 2026-12-01 | — | — | Tidak ditemukan dataset SKD CPNS terstruktur yang relevan pada hasil pencarian (hasil didominasi video/Drive tanpa lisensi jelas) | rejected (tidak ada kandidat) | Folder Google Drive tanpa lisensi = tidak sah untuk ingestion. |
| D9 | GitHub code search `cpns soal json`, `TWK TIU TKP dataset`, dll. (via pencarian web) | 2026-12-01 | — | — | Kandidat lain yang muncul: `Sakbanullah/tryoutsim` (dokumentasi saja, belum ada implementasi/data menurut README-nya), `riqayadev/tryout-cpns` (data di Supabase, lisensi tidak jelas dari hasil pencarian) | reference_only | Tidak ada kandidat tambahan yang memenuhi syarat lisensi + data terstruktur saat ini. |

## Query pencarian yang dijalankan (2026-12-01)

1. `Kepmen PANRB 674 2026 SKD CPNS ambang batas TWK TIU TKP` — mengonfirmasi aturan dari banyak sumber sekunder, lalu diverifikasi ke PDF resmi R1.
2. `github JalurASN RokiFauziErenJaegar jalurasn CPNS questions MIT`
3. `site:github.com CPNS soal TWK TIU TKP json dataset` — menemukan D7, D9.
4. `huggingface datasets CPNS SKD TWK TIU TKP soal` — tidak ada dataset relevan (D8).
5. `formasicpns latihan soal CPNS 305 soal softwarehub latihan soal CPNS` — mengonfirmasi D4 aktif; lisensi tetap tidak jelas.

## Prinsip yang berlaku

- Semua soal impor mulai sebagai `draft`/`needs_review`; tidak ada approval massal hanya karena lisensi atau persetujuan LLM.
- Holdout hanya dari soal yang belum pernah dilihat pemilik; D6 gugur sebagai holdout secara desain.
- Generator TIU deterministik milik proyek (PRD §5.3 fallback) adalah jalur utama menambah holdout yang sah.
