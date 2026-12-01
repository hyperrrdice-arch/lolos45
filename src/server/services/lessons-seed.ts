import type Database from "better-sqlite3";
import { TOPICS } from "@/domain/exam/taxonomy";

// 21 pelajaran (PRD §10): tujuan, konsep, contoh terapan, kesalahan umum, checklist recall, sitasi.
// Isi ditulis dari ruang lingkup resmi Lampiran I F KepmenPANRB 674/2026 dan materi Modul pemilik.
interface Lesson {
  title: string;
  body: string;
  sources: { sourceId: string; locator: string }[];
}

const KEPMEN = { sourceId: "kepmenpanrb-674-2026", locator: "Lampiran I F" };
const MODUL = { sourceId: "modul-cpns-45-hari-owner", locator: "materi per topik" };

function L(title: string, sections: [string, string][], extraSources: { sourceId: string; locator: string }[] = []): Lesson {
  return {
    title,
    body: sections.map(([h, b]) => `## ${h}\n${b}`).join("\n\n"),
    sources: [KEPMEN, MODUL, ...extraSources],
  };
}

const TUJUAN = "Tujuan";
const KONSEP = "Konsep kunci";
const CONTOH = "Contoh terapan";
const SALAH = "Kesalahan umum";
const RECALL = "Checklist recall";

export const LESSONS: Record<string, Lesson> = {
  "twk.nasionalisme": L("Nasionalisme inklusif", [
    [TUJUAN, "Mengenali sikap nasionalisme yang menjaga persatuan tanpa menghapus keberagaman, dan membedakannya dari chauvinisme (mengunggulkan kelompok sendiri) maupun sikap pasif."],
    [KONSEP, "- Nasionalisme: cinta tanah air, kesadaran berbangsa-bernegara, penghargaan pada keberagaman, komitmen persatuan.\n- Inklusif berarti semua kelompok dilibatkan dengan kriteria bersama (musyawarah, kebutuhan objektif), bukan dominasi mayoritas.\n- Nasionalisme tidak identik dengan menolak kritik: perbaikan berbasis fakta justru menjaga kepentingan nasional."],
    [CONTOH, "Warga berbagai suku menyusun program kampung. Sikap paling nasionalis: melibatkan semua kelompok dalam musyawarah dengan kriteria kebutuhan bersama — bukan menyeragamkan tradisi atau mengutamakan suku mayoritas."],
    [SALAH, "- Memilih opsi 'mengutamakan kelompok mayoritas' karena terasa patriotik.\n- Menganggap kritik terhadap kebijakan sebagai tidak nasionalis.\n- Menyeragamkan budaya dianggap memperkuat persatuan."],
    [RECALL, "- Sebutkan 4 unsur nasionalisme menurut Lampiran I F.\n- Bedakan nasionalisme inklusif vs chauvinisme dengan satu contoh."],
  ]),
  "twk.integritas": L("Integritas dan konflik kepentingan", [
    [TUJUAN, "Menerapkan kejujuran, akuntabilitas, dan pengelolaan konflik kepentingan dalam kasus administrasi sehari-hari."],
    [KONSEP, "- Integritas: keselarasan pikiran, ucapan, sikap, tindakan atas dasar kejujuran dan tanggung jawab.\n- Selisih sekecil apa pun pada laporan: periksa bukti, laporkan, koreksi lewat prosedur — jangan diubah tanpa jejak.\n- Hadiah terkait jabatan (gratifikasi) berpotensi konflik kepentingan: tolak/ laporkan sesuai aturan.\n- Tekanan atasan atau kepentingan pribadi tidak membenarkan pelanggaran prosedur."],
    [CONTOH, "Petugas menemukan selisih kecil pada laporan yang sudah disetujui. Tindakan tepat: memeriksa bukti, melaporkan selisih, dan mengoreksi melalui prosedur terdokumentasi."],
    [SALAH, "- 'Kecil, abaikan saja.'\n- Menyalahkan petugas sebelumnya tanpa pemeriksaan.\n- Mengoreksi angka tanpa jejak audit."],
    [RECALL, "- Jelaskan langkah koreksi selisih laporan yang benar.\n- Mengapa gratifikasi terkait jabatan bermasalah meski 'sekadar terima kasih'?"],
  ]),
  "twk.bela_negara": L("Bela negara bagi warga sipil", [
    [TUJUAN, "Mengidentifikasi bentuk bela negara non-militer yang sah: kontribusi sesuai peran, menjaga ketertiban dan keamanan informasi, kesiapsiagaan bencana."],
    [KONSEP, "- Nilai dasar: cinta tanah air, kesadaran berbangsa-bernegara, setia pada Pancasila, rela berkorban, kemampuan awal bela negara.\n- Dasar hukum: Pasal 27 ayat (3) dan Pasal 30 ayat (1) UUD NRI 1945.\n- Di era digital: verifikasi informasi sebelum menyebarkan adalah kontribusi sipil yang nyata."],
    [CONTOH, "Menerima kabar palsu berpotensi kerusuhan: periksa sumber, jangan sebarkan, laporkan lewat kanal yang sesuai. Mengorbankan waktu/tenaga dalam penanganan bencana juga bentuk bela negara."],
    [SALAH, "- Meneruskan hoaks 'untuk berjaga-jaga'.\n- Mengancam pengirim informasi.\n- Menganggap bela negara hanya urusan militer."],
    [RECALL, "- Sebutkan dasar pasal bela negara.\n- Beri 3 contoh bela negara sipil di tempat kerja."],
  ]),
  "twk.konsensus": L("Empat konsensus kebangsaan", [
    [TUJUAN, "Menguasai Pancasila, UUD NRI 1945, NKRI, dan Bhinneka Tunggal Ika beserta pasal-pasal yang paling sering diujikan."],
    [KONSEP, "- Pancasila: sila 2 kemanusiaan (martabat manusia), sila 4 musyawarah, sila 5 keadilan sosial (akses & manfaat adil).\n- UUD: Pasal 1(3) negara hukum; Pasal 7 masa jabatan presiden 5 tahun, maks 1x dipilih kembali; Pasal 18 pemda dalam NKRI; Pasal 23E BPK; Pasal 24C MK menguji UU terhadap UUD; Pasal 27(1) persamaan kedudukan; Pasal 35 bendera, 36 bahasa, 36A lambang, 36B lagu kebangsaan.\n- NKRI: daerah berwenang dalam kerangka negara kesatuan, bukan kedaulatan terpisah.\n- Bhinneka: persatuan dalam keberagaman — penghormatan dan kesetaraan.\n- Sejarah kunci: Sumpah Pemuda 28 Okt 1928; Proklamasi 17 Agu 1945; penetapan UUD 18 Agu 1945."],
    [CONTOH, "Kebijakan memberi akses setara warga miskin dan kaya paling langsung terkait sila kelima: Keadilan sosial bagi seluruh rakyat Indonesia."],
    [SALAH, "- Tertukar MK (UU vs UUD) dan MA (peraturan di bawah UU vs UU).\n- Tertukar Pasal 35/36/36A/36B.\n- Mengira pemerataan menghapus kewenangan daerah."],
    [RECALL, "- Ucapkan urutan: bendera, bahasa, lambang, lagu kebangsaan beserta pasalnya.\n- Lembaga apa yang menguji UU terhadap UUD?"],
  ]),
  "twk.bahasa": L("Bahasa Indonesia baku dan efektif", [
    [TUJUAN, "Memilih kalimat efektif, bentuk baku, dan simpulan teks yang setia pada isi bacaan."],
    [KONSEP, "- Kalimat efektif: subjek-predikat jelas, hemat, tidak ada pengulangan subjek atau konjungsi ganda ('karena ... sehingga').\n- Imbuhan di- digabung dengan kata kerja; kata depan di dipisah dari kata tempat.\n- Bentuk baku contoh: risiko, praktik, aktivitas (bukan resiko, praktek, aktifitas).\n- Simpulan hanya boleh menggabungkan informasi yang dinyatakan teks — data persentase tidak menyimpulkan kepuasan."],
    [CONTOH, "'Petugas memeriksa berkas sebelum menerbitkan surat' adalah kalimat efektif: subjek dan predikat jelas tanpa pengulangan."],
    [SALAH, "- Memilih kalimat panjang yang terasa formal padahal berbelit.\n- Menambah kesimpulan di luar teks.\n- Tertukar di- imbuhan dan di kata depan."],
    [RECALL, "- Perbaiki: 'Para petugas-petugas memeriksa daripada berkas.'\n- Kapan 'di' ditulis pisah?"],
  ]),
  "tiu.silogisme": L("Silogisme: deduksi yang pasti", [
    [TUJUAN, "Menarik satu-satunya kesimpulan yang pasti benar dari premis, tanpa asumsi tambahan."],
    [KONSEP, "- Perlakukan premis sebagai himpunan: 'Semua A adalah B' berarti A ⊆ B; 'Sebagian A adalah B' berarti irisan tidak kosong.\n- Rantai pasti: Sebagian P adalah A; Semua A adalah B → Sebagian P adalah B.\n- Kesimpulan 'semua' dari premis 'sebagian' selalu tidak pasti.\n- Negasi: 'Tidak ada A yang B' menutup seluruh irisan."],
    [CONTOH, "Sebagian pegawai adalah auditor; semua auditor memahami standar. Pasti benar: sebagian pegawai memahami standar. Pilihan 'semua pegawai auditor' melampaui premis."],
    [SALAH, "- Menambah fakta dunia nyata di luar premis.\n- Membalik arah himpunan (A⊆B dianggap B⊆A).\n- Memilih kesimpulan yang 'mungkin benar' padahal diminta 'pasti benar'."],
    [RECALL, "- Gambar diagram Venn untuk: Sebagian X adalah Y; Semua Y adalah Z.\n- Kapan kesimpulan pasti tidak dapat ditarik?"],
  ]),
  "tiu.induktif": L("Penalaran induktif: pola dan generalisasi", [
    [TUJUAN, "Menemukan pola hubungan dari rangkaian data dan memilih generalisasi yang paling didukung bukti."],
    [KONSEP, "- Periksa selisih, rasio, dan selisih tingkat dua sebelum menebak pola eksotik.\n- Generalisasi terkuat adalah yang konsisten dengan semua data, bukan yang paling umum.\n- Data anomali: cek apakah ia pengecualian yang dinyatakan atau justru kunci pola."],
    [CONTOH, "3, 6, 10, 15, 21: selisih +3,+4,+5,+6 → berikutnya +7 = 28."],
    [SALAH, "- Memaksakan pola kali dua pada data aditif.\n- Mengabaikan satu data yang tidak cocok.\n- Memilih generalisasi yang melampaui data."],
    [RECALL, "- Temukan pola: 5, 9, 15, 23, 33 (selisih +4,+6,+8,+10 → 45).\n- Apa beda induktif dan deduktif?"],
  ]),
  "tiu.analitis": L("Penalaran analitis: urutan dan batasan", [
    [TUJUAN, "Menyusun susunan yang memenuhi semua batasan dan membuktikan keunikannya sebelum menjawab."],
    [KONSEP, "- Tulis batasan sebagai relasi: A<B (A sebelum B), 'tepat bersebelahan', 'bukan di ujung'.\n- Bangun rantai terpanjang dulu, lalu sisipkan elemen bebas; enumerasi sisa kemungkinan bila perlu.\n- Jika lebih dari satu susunan sah, jawaban atas posisi tertentu hanya sah bila sama di semua susunan."],
    [CONTOH, "Batasan A<B, B<C, C<D memaksa urutan A,B,C,D — posisi ketiga pasti C."],
    [SALAH, "- Berhenti pada susunan pertama yang cocok tanpa cek keunikan.\n- Membaca 'sebelum' sebagai 'tepat sebelum'.\n- Mengabaikan batasan negatif ('tidak bersebelahan')."],
    [RECALL, "- Susun: P sebelum Q; R sesudah Q; S bukan terakhir. Posisi apa yang sudah pasti?"],
  ]),
  "tiu.hitung": L("Berhitung cepat dan tepat", [
    [TUJUAN, "Menghitung persen, pecahan, dan operasi campuran dengan jalur pendek yang tetap dapat diperiksa."],
    [KONSEP, "- Persen: x% dari N = N × x/100. Gunakan patokan 10% lalu skala.\n- Pecahan setara: samakan penyebut hanya bila perlu; coret faktor bersama lebih dulu.\n- Estimasi dulu untuk membuang opsi yang mustahil, lalu hitung tepat."],
    [CONTOH, "35% dari 240 = 10% (24) × 3,5 = 84."],
    [SALAH, "- Mengalikan persen ke bilangan yang salah (basis berubah).\n- Menjumlah pecahan tanpa menyamakan penyebut.\n- Tidak memeriksa kewajaran hasil."],
    [RECALL, "- Hitung 15% dari 360 (=54) dan 3/4 dari 96 (=72) tanpa kalkulator."],
  ]),
  "tiu.deret": L("Deret angka: baca selisihnya", [
    [TUJUAN, "Mengklasifikasikan deret dalam 10 detik: beda tetap, beda bertingkat, rasio, selang-seling, atau kombinasi."],
    [KONSEP, "- Langkah 1: tulis selisih antar suku. Langkah 2: bila selisih berubah teratur, itu pola utamanya.\n- Rasio: cek pembagian bila pertumbuhan cepat.\n- Deret selang-seling: pisahkan posisi ganjil dan genap.\n- Kuadrat/kubik: kenali 1,4,9,16,25 dan 1,8,27,64."],
    [CONTOH, "4, 7, 12, 19, 28: selisih +3,+5,+7,+9 → berikutnya +11 = 39."],
    [SALAH, "- Menebak dari dua suku pertama saja.\n- Mengabaikan pola selang-seling.\n- Selisih tingkat dua tidak diperiksa."],
    [RECALL, "- Klasifikasikan: 2, 6, 18, 54 (rasio 3); 5, 10, 8, 16, 14 (selang-seling)."],
  ]),
  "tiu.perbandingan": L("Perbandingan kuantitatif", [
    [TUJUAN, "Memutuskan hubungan dua besaran (lebih besar, lebih kecil, sama, atau tidak dapat ditentukan) dengan bukti, bukan intuisi."],
    [KONSEP, "- Rasio a:b dengan nilai pertama diketahui: pengali = nilai/a; nilai kedua = b × pengali.\n- Membandingkan pecahan: kali silang (a/b vs c/d → bandingkan a·d dan c·b).\n- 'Tidak dapat ditentukan' adalah jawaban sah bila informasi kurang — jangan dipaksakan."],
    [CONTOH, "Rasio 3:5, nilai pertama 18 → pengali 6 → nilai kedua 30."],
    [SALAH, "- Menambah selisih rasio ke nilai (18 + 2 = 20).\n- Menganggap data selalu cukup.\n- Kali silang terbalik."],
    [RECALL, "- Mana lebih besar: 5/8 atau 7/11? (55 vs 56 → 7/11)."],
  ]),
  "tiu.cerita": L("Soal cerita: modelkan dulu", [
    [TUJUAN, "Mengubah cerita menjadi model matematika satu baris sebelum menghitung: kerja sama, kecepatan, diskon, campuran, rata-rata."],
    [KONSEP, "- Kerja bersama: laju dijumlahkan; waktu = 1/(1/a + 1/b) = ab/(a+b).\n- Diskon: harga akhir = harga × (100 − d)%. Diskon bertingkat tidak dijumlahkan.\n- Kecepatan: jarak = kecepatan × waktu; papasan = jumlah laju.\n- Rata-rata gabungan berbobot menurut jumlah anggota."],
    [CONTOH, "A selesai 6 hari, B 12 hari. Bersama: 6×12/(6+12) = 4 hari."],
    [SALAH, "- Merata-rata waktu kerja ((6+12)/2).\n- Menjumlah diskon 20% + 10% menjadi 30%.\n- Tertukar satuan menit/jam."],
    [RECALL, "- Rumus waktu kerja bersama dua orang?\n- Harga 200.000 diskon 25% → ? (150.000)"],
  ]),
  "tiu.figural.serial": L("Figural serial: satu perubahan per langkah", [
    [TUJUAN, "Membaca urutan gambar sebagai rangkaian transformasi: rotasi, penambahan/pengurangan elemen, pergeseran posisi, pergantian isi."],
    [KONSEP, "- Pisahkan atribut: bentuk, jumlah, arah, isi (kosong/penuh), posisi. Lacak satu per satu.\n- Rotasi panah: 45° atau 90° per langkah searah/lawan jarum jam.\n- Bila dua atribut berubah bersamaan, catat periodenya masing-masing."],
    [CONTOH, "↑ → ↓ ← ↑: arah berputar 90° searah jarum jam; setelah ↑ berikutnya →. (Pola modul: rotasi konsisten.)"],
    [SALAH, "- Menebak dari gambar terakhir saja.\n- Mengabaikan atribut jumlah titik/elemen.\n- Tertukar arah rotasi."],
    [RECALL, "- Lacak: ● ○ ● ○ ... atribut apa yang berperiodik?"],
  ]),
  "tiu.figural.analogi": L("Figural analogi: pindahkan hubungannya", [
    [TUJUAN, "Merumuskan hubungan pasangan pertama dalam satu kalimat, lalu menerapkan kalimat yang sama ke pasangan kedua."],
    [KONSEP, "- Hubungan umum: kosong→penuh, besar→kecil, jumlah digandakan, rotasi 90°, cermin.\n- Uji hubungan pada pasangan pertama secara utuh sebelum melihat opsi.\n- Opsi pengecoh biasanya memakai hubungan mirip tapi tidak identik."],
    [CONTOH, "○ : ● = □ : ■ — hubungan 'kosong menjadi penuh' diterapkan ke persegi."],
    [SALAH, "- Memilih gambar yang mirip bentuknya, bukan hubungannya.\n- Hubungan dirumuskan terlalu umum ('berubah')."],
    [RECALL, "- Rumuskan hubungan: △ : △△ = ○ : ? (○○)"],
  ]),
  "tiu.figural.matriks": L("Penalaran matriks 3×3", [
    [TUJUAN, "Menemukan aturan baris/kolom pada matriks: pengulangan bentuk, penambahan elemen, atau gabungan dua sel pertama menjadi sel ketiga."],
    [KONSEP, "- Baca per baris dulu, lalu per kolom; aturan yang benar berlaku untuk keduanya atau konsisten di semua baris.\n- Aturan jumlah: sel ketiga = sel pertama + kedua (elemen digabung).\n- Aturan rotasi bentuk Latin: setiap bentuk muncul sekali per baris dan kolom."],
    [CONTOH, "Baris 1: ↑ → ↓; baris 2: → ↓ ←; baris 3: ↓ ← ? — setiap baris adalah rotasi 90° berurutan, jadi ? = ↑."],
    [SALAH, "- Hanya mencocokkan satu baris.\n- Mengabaikan aturan kolom yang bertentangan.\n- Menebak bentuk yang 'sering muncul'."],
    [RECALL, "- Matriks bentuk Latin ○ ■ △ / ■ △ ○ / △ ○ ? → ■."],
  ]),
  "tkp.pelayanan": L("Pelayanan publik: membantu dalam batas tugas", [
    [TUJUAN, "Memilih tindakan pelayanan yang ramah, cekatan, setara, dan tetap dalam kewenangan — pola rubrik latihan modul."],
    [KONSEP, "- Terbaik biasanya: bantu aktif + jelaskan prosedur + tawarkan alternatif sah (pendampingan, prioritas lansia/disabilitas, kanal lain).\n- Tolak yang diskriminatif, mempersulit, atau melampaui kewenangan (mis. mengisi data pribadi warga tanpa izin).\n- Antrean panjang bukan alasan menurunkan kualitas; kelola antrean dan ekspektasi."],
    [CONTOH, "Lansia tidak paham formulir daring dan antrean panjang: dampingi pengisian di meja bantuan khusus tanpa mengambil alih antrean orang lain secara tidak adil."],
    [SALAH, "- Memilih opsi pasif ('tunggu saja').\n- Mendahulukan yang dikenal.\n- Menjanjikan hasil di luar kewenangan."],
    [RECALL, "- Sebutkan 3 ciri opsi bernilai tinggi pada soal pelayanan."],
  ]),
  "tkp.jejaring": L("Jejaring kerja: kolaborasi yang sah", [
    [TUJUAN, "Membangun kolaborasi internal/eksternal lewat jalur resmi, berbagi informasi yang boleh dibagikan, dan melibatkan pihak terkait sejak awal."],
    [KONSEP, "- Libatkan unit/pihak terkait sejak perencanaan, bukan setelah masalah muncul.\n- Berbagi data mengikuti aturan: agregat/anonim untuk publik, rinci hanya ke pihak berwenang.\n- Konflik antarunit diselesaikan lewat koordinasi dan eskalasi resmi, bukan jalan pintas personal."],
    [CONTOH, "Unit lain butuh data: sediakan sesuai kewenangan dan format resmi sambil menawarkan koordinasi berkala."],
    [SALAH, "- Menahan informasi demi keunggulan unit.\n- Membagikan data pribadi lewat kanal pribadi.\n- Menghindari pihak yang sulit diajak kerja sama."],
    [RECALL, "- Kapan eskalasi lebih baik daripada negosiasi informal?"],
  ]),
  "tkp.sosbud": L("Sosial budaya: setara dalam keberagaman", [
    [TUJUAN, "Menangani perbedaan budaya/adat/agama dengan penghormatan, kesetaraan layanan, dan solusi yang tidak mengorbankan aturan."],
    [KONSEP, "- Layanan tidak boleh berbeda karena latar belakang warga.\n- Akomodasi budaya dimungkinkan selama tidak melanggar aturan dan hak orang lain.\n- Mediasi: dengarkan semua pihak, fokus pada kepentingan bersama."],
    [CONTOH, "Kegiatan kantor berbenturan dengan hari besar sebagian pegawai: atur jadwal/piket secara adil dan transparan, bukan membatalkan sepihak."],
    [SALAH, "- Mengistimewakan mayoritas.\n- Menganggap perbedaan sebagai gangguan.\n- Memaksakan satu kebiasaan ke semua orang."],
    [RECALL, "- Bedakan akomodasi yang sah dan diskriminasi positif yang melanggar aturan."],
  ]),
  "tkp.adaptasi_tik": L("Adaptasi TIK dan keamanan informasi", [
    [TUJUAN, "Memanfaatkan sistem baru secara bijak: belajar aktif, verifikasi kanal resmi, dan tidak membagikan kredensial apa pun."],
    [KONSEP, "- Email/telepon meminta kata sandi = phishing: jangan klik, verifikasi lewat kanal independen, laporkan sebagai insiden.\n- Sistem baru: ikuti pelatihan, coba di lingkungan uji, bantu rekan tanpa mengambil alih akunnya.\n- Data dinas hanya di perangkat/aplikasi yang disetujui."],
    [CONTOH, "Email meminta kata sandi akun dinas melalui tautan: jangan dibuka; verifikasi ke unit TI dan laporkan."],
    [SALAH, "- Membagikan kata sandi ke 'admin' lewat pesan.\n- Menolak sistem baru dan kembali ke cara manual tanpa izin.\n- Memakai aplikasi pribadi untuk data dinas."],
    [RECALL, "- Sebutkan 3 tanda phishing.\n- Apa langkah pertama saat menerima permintaan kredensial?"],
  ]),
  "tkp.profesional": L("Profesionalisme: tanggung jawab hasil", [
    [TUJUAN, "Menunjukkan akuntabilitas: verifikasi sebelum tanda tangan, transparansi risiko, mengelola konflik kepentingan, dan menolak gratifikasi."],
    [KONSEP, "- Tanda tangan = tanggung jawab pribadi atas isi; periksa dulu meski dokumen dari atasan.\n- Risiko diketahui lebih awal: laporkan + usulkan mitigasi, jangan ditutupi.\n- Konflik kepentingan: ungkapkan dan minta pengalihan tugas.\n- Uang 'terima kasih' di loket: tolak sopan, jelaskan aturan, ikuti prosedur gratifikasi bila tidak dapat ditolak."],
    [CONTOH, "Diminta menandatangani laporan belum diperiksa: jelaskan kebutuhan verifikasi dan selesaikan pemeriksaan sebelum tanda tangan."],
    [SALAH, "- Menandatangani karena perintah atasan tanpa membaca.\n- Menyembunyikan keterlambatan sampai ditanya.\n- Menerima pemberian karena 'semua orang juga menerima'."],
    [RECALL, "- Apa beda loyalitas pada atasan dan loyalitas pada aturan?"],
  ]),
  "tkp.anti_radikalisme": L("Anti radikalisme: proporsional dan berbasis bukti", [
    [TUJUAN, "Menolak kekerasan dan pemaksaan kehendak sambil tetap menghormati perbedaan keyakinan dan kritik yang sah."],
    [KONSEP, "- Bedakan: perbedaan keyakinan/kritik damai (dilindungi) vs ajakan kekerasan/pemaksaan (ditolak dan dilaporkan).\n- Respons berbasis perilaku dan bukti, bukan prasangka terhadap kelompok.\n- Ancaman konkret: jangan sebarkan, dokumentasikan seperlunya, laporkan via kanal berwenang; ancaman segera → aparat."],
    [CONTOH, "Rekan menyebar ajakan kekerasan di grup kantor: tolak dengan jelas, jelaskan batas perilaku, laporkan sesuai risiko dan prosedur — tanpa menyerang keyakinan pribadinya."],
    [SALAH, "- Melaporkan orang hanya karena berbeda keyakinan.\n- Menyebarkan ulang konten radikal 'untuk bukti' ke publik.\n- Mengabaikan ajakan kekerasan karena disampaikan bercanda."],
    [RECALL, "- Sebutkan garis batas kritik sah vs radikalisme menurut modul."],
  ]),
};

export function seedLessons(d: Database.Database): void {
  const now = new Date().toISOString();
  const tx = d.transaction(() => {
    for (const t of TOPICS) {
      const lesson = LESSONS[t.id];
      if (!lesson) continue;
      d.prepare(
        `INSERT INTO lessons(id, topic_id, version, title, body_md, source_refs_json, status, reviewed_at)
         VALUES (?, ?, 1, ?, ?, ?, 'approved', ?)
         ON CONFLICT(id) DO UPDATE SET title=excluded.title, body_md=excluded.body_md, source_refs_json=excluded.source_refs_json, reviewed_at=excluded.reviewed_at`,
      ).run(`lesson-${t.id}`, t.id, lesson.title, lesson.body, JSON.stringify(lesson.sources), now);
      // Chunk pengetahuan untuk RAG FTS5 (hanya materi terverifikasi; bukan soal holdout).
      d.prepare("DELETE FROM knowledge_chunks WHERE id=?").run(`chunk-${t.id}`);
      d.prepare(
        "INSERT INTO knowledge_chunks(id, source_id, locator, body, topic_id, version, status) VALUES (?,?,?,?,?,1,'approved')",
      ).run(`chunk-${t.id}`, "lolos45-lessons", `pelajaran ${t.id}`, `${lesson.title}. ${lesson.body.replace(/[#*`]/g, "")}`, t.id);
    }
    // Chunk aturan resmi untuk sitasi tutor.
    d.prepare("DELETE FROM knowledge_chunks WHERE id='chunk-rules-674'").run();
    d.prepare(
      "INSERT INTO knowledge_chunks(id, source_id, locator, body, topic_id, version, status) VALUES ('chunk-rules-674','kepmenpanrb-674-2026','Lampiran I & II',?,NULL,1,'approved')",
    ).run(
      "Aturan SKD CPNS 2026 menurut KepmenPANRB 674/2026: 110 soal (TWK 30, TIU 35, TKP 45), durasi 100 menit (130 menit untuk disabilitas sensorik netra pada kebutuhan khusus). Skor TWK/TIU benar 5 salah atau kosong 0; TKP setiap jawaban bernilai 1 sampai 5, kosong 0. Nilai maksimum TWK 150, TIU 175, TKP 225, total 550. Ambang batas umum TWK 65, TIU 80, TKP 166. Kebutuhan cum laude dan diaspora: total minimal 311 dan TIU minimal 85. Disabilitas dan putra/putri Papua: total minimal 286 dan TIU minimal 60. Peserta SKB paling banyak tiga kali kebutuhan jabatan dari yang memenuhi ambang batas dan berperingkat terbaik.",
    );
  });
  tx();
}
