// Taksonomi resmi SKD 2026 — KepmenPANRB 674/2026 Lampiran I F (hlm. 15-18).
// 21 topik daun (leaf). ID stabil; jangan diubah tanpa migrasi data.
export type Section = "TWK" | "TIU" | "TKP";

export interface Topic {
  id: string;
  section: Section;
  label: string;
  /** Deskripsi kompetensi resmi (ringkasan setia dari Lampiran I F). */
  officialScope: string;
}

export const TOPICS: Topic[] = [
  // TWK (5)
  { id: "twk.nasionalisme", section: "TWK", label: "Nasionalisme", officialScope: "Memahami, menghayati, dan mengaktualisasikan nilai nasionalisme: cinta tanah air, kesadaran berbangsa dan bernegara, penghargaan terhadap keberagaman, komitmen menjaga persatuan dan kesatuan bangsa." },
  { id: "twk.integritas", section: "TWK", label: "Integritas", officialScope: "Memahami dan menerapkan integritas: keselarasan pikiran, perkataan, sikap, dan tindakan berdasarkan kejujuran, tanggung jawab, konsistensi, keteguhan moral, dan komitmen pada kepentingan bangsa dan negara." },
  { id: "twk.bela_negara", section: "TWK", label: "Bela Negara", officialScope: "Memahami dan mengaktualisasikan nilai dasar bela negara: cinta tanah air, kesadaran berbangsa dan bernegara, setia pada Pancasila, rela berkorban, dan kemampuan awal bela negara sesuai peran dan peraturan." },
  { id: "twk.konsensus", section: "TWK", label: "Empat Konsensus Kebangsaan", officialScope: "Memahami, menganalisis, dan menerapkan empat konsensus kebangsaan: Pancasila, UUD NRI 1945, NKRI, dan Bhinneka Tunggal Ika sebagai landasan kehidupan bermasyarakat, berbangsa, dan bernegara." },
  { id: "twk.bahasa", section: "TWK", label: "Bahasa Indonesia", officialScope: "Pengetahuan kebahasaan dan kemampuan menggunakan Bahasa Indonesia dengan baik dan benar untuk memahami, menggunakan, mengevaluasi, dan merefleksi informasi." },
  // TIU verbal (3)
  { id: "tiu.silogisme", section: "TIU", label: "Silogisme", officialScope: "Bernalar deduktif: menghubungkan premis-premis untuk menarik satu kesimpulan logis yang pasti benar tanpa asumsi di luar informasi." },
  { id: "tiu.induktif", section: "TIU", label: "Penalaran Induktif", officialScope: "Mengidentifikasi pola hubungan, tren, atau prinsip umum dari rangkaian informasi terpisah untuk merumuskan generalisasi atau perkiraan yang paling berpeluang benar." },
  { id: "tiu.analitis", section: "TIU", label: "Penalaran Analitis", officialScope: "Mengurai informasi kompleks, memetakan hubungan antarvariabel, serta menyusun atau mengevaluasi kombinasi keputusan yang valid berdasarkan syarat dan batasan." },
  // TIU numerik (4)
  { id: "tiu.hitung", section: "TIU", label: "Berhitung", officialScope: "Kemampuan hitung sederhana." },
  { id: "tiu.deret", section: "TIU", label: "Deret Angka", officialScope: "Melihat pola hubungan angka." },
  { id: "tiu.perbandingan", section: "TIU", label: "Perbandingan Kuantitatif", officialScope: "Menarik kesimpulan berdasarkan dua atau tiga data kuantitatif." },
  { id: "tiu.cerita", section: "TIU", label: "Soal Cerita", officialScope: "Melakukan analisis kuantitatif dari informasi yang diberikan." },
  // TIU figural (3)
  { id: "tiu.figural.serial", section: "TIU", label: "Figural Serial", officialScope: "Melihat pola hubungan dalam bentuk gambar secara berurutan." },
  { id: "tiu.figural.analogi", section: "TIU", label: "Figural Analogi", officialScope: "Bernalar melalui perbandingan dua gambar yang memiliki hubungan tertentu, lalu menerapkan konsep hubungan itu pada situasi lain." },
  { id: "tiu.figural.matriks", section: "TIU", label: "Penalaran Matriks", officialScope: "Memahami pola melalui berbagai perspektif dan menentukan perspektif yang menyelesaikan permasalahan." },
  // TKP (6)
  { id: "tkp.pelayanan", section: "TKP", label: "Pelayanan Publik", officialScope: "Memberikan pelayanan terbaik kepada publik: ramah, cekatan, tanpa pamrih, dan memperbaiki kualitas pelayanan secara berkesinambungan." },
  { id: "tkp.jejaring", section: "TKP", label: "Jejaring Kerja", officialScope: "Membangun dan memelihara kolaborasi internal dan eksternal yang mendorong peran aktif berbagai pihak untuk mencapai tujuan organisasi." },
  { id: "tkp.sosbud", section: "TKP", label: "Sosial Budaya", officialScope: "Membangun hubungan sosial yang positif dengan penghargaan terhadap keragaman latar belakang sosial budaya demi komunitas yang harmonis dan terintegrasi." },
  { id: "tkp.adaptasi_tik", section: "TKP", label: "Adaptasi TIK", officialScope: "Menyesuaikan diri terhadap perkembangan TIK: menerima dan memanfaatkan TIK secara bijak untuk mempermudah tugas dengan mematuhi prinsip etis." },
  { id: "tkp.profesional", section: "TKP", label: "Profesionalisme", officialScope: "Menampilkan keahlian di bidangnya, mengedepankan akuntabilitas dan integritas, serta menunjukkan komitmen bekerja dan berkontribusi dalam organisasi." },
  { id: "tkp.anti_radikalisme", section: "TKP", label: "Anti Radikalisme", officialScope: "Berpikir dan bertindak bijak, menolak segala bentuk kekerasan dan pemaksaan kehendak atas keyakinan pribadi, serta menerima perbedaan ideologi yang tidak bertentangan dengan ideologi bangsa." },
];

export const TOPIC_IDS = TOPICS.map((t) => t.id);
export const TOPIC_BY_ID = new Map(TOPICS.map((t) => [t.id, t]));
export function sectionOfTopic(topicId: string): Section | null {
  return TOPIC_BY_ID.get(topicId)?.section ?? null;
}
export function topicsOfSection(section: Section): Topic[] {
  return TOPICS.filter((t) => t.section === section);
}
