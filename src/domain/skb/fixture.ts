import type { SkbQuestion, SkbOptionId } from "./question";

// Fixture SINTETIS untuk pengujian format & jalur belajar SKB (Brief Upgrade
// SKB F1). Fixture ini TIDAK mewakili kisi-kisi atau bank jabatan mana pun.
// Semua kunci dihitung dari parameter generator di berkas ini (bukan ditebak),
// dan setiap item divalidasi SkbQuestionSchema saat seed.

export interface FixtureLessonContent {
  title: string;
  goal: string;
  competency: string;
  explanation: string;
  example: string;
  mistakes: string;
  summary: string;
  sourceRefs: { id: string; locator: string }[];
}

export interface FixtureTopic {
  id: string;
  slug: string;
  label: string;
  coverageLabel: "Kisi-kisi resmi" | "Rujukan teknis" | "Referensi historis" | "Pengayaan";
  competency: string;
  indicatorId: string;
  indicatorLabel: string;
  lesson: FixtureLessonContent | null;
}

export interface FixtureTrack {
  trackId: string;
  revisionId: string;
  code: string;
  title: string;
  profileLabel: string;
  questionCount: number;
  durationSeconds: number;
  dominantCalc: boolean;
  topics: FixtureTopic[];
}

export interface FixtureItem {
  question: SkbQuestion;
  split: "learning" | "simulation";
}

const SRC = { id: "fixture-rule-1", locator: "aturan sintetis 1" };

function lesson(title: string, competency: string, body: string): FixtureLessonContent {
  return {
    title,
    goal: `Setelah membaca materi sintetis ini, peserta mampu menjelaskan ${competency.toLowerCase()} dan menyelesaikan satu contoh tanpa bantuan.`,
    competency,
    explanation: body,
    example: "Contoh sintetis: meja simulasi memproses 8 berkas tiap jam; dalam 3 jam pada laju tetap hasilnya 8 × 3 = 24 berkas.",
    mistakes: "Kesalahan umum sintetis: menjumlahkan laju dengan waktu, bukan mengalikannya; dan mengabaikan satuan saat membandingkan dua hasil.",
    summary: `Rangkuman sintetis: ${competency} dikerjakan dengan menuliskan laju/satuan terlebih dahulu, lalu menghitung langkah demi langkah.`,
    sourceRefs: [SRC],
  };
}

export const FIXTURE_TRACKS: FixtureTrack[] = [
  {
    trackId: "fixture-track-a",
    revisionId: "fixture-track-1",
    code: "FIXTURE-A",
    title: "Profil Fixture Sintetis A (dominan hitungan)",
    profileLabel: "Fixture sintetis — 80 soal, 90 menit, dominan hitungan",
    questionCount: 80,
    durationSeconds: 90 * 60,
    dominantCalc: true,
    topics: [
      {
        id: "fixture-topic-prosedur", slug: "prosedur-simulasi", label: "Prosedur Simulasi",
        coverageLabel: "Pengayaan", competency: "Menghitung kapasitas proses pada laju tetap",
        indicatorId: "fixture-indikator-prosedur", indicatorLabel: "Hitung kapasitas dari laju dan waktu",
        lesson: lesson("Prosedur Simulasi: Kapasitas Proses", "Menghitung kapasitas proses pada laju tetap",
          "Penjelasan orisinal sintetis: kapasitas adalah hasil kali laju (satuan per waktu) dengan durasi. Tulis satuan di setiap langkah agar pengecoh berupa penjumlahan laju dan waktu mudah dikenali."),
      },
      {
        id: "fixture-topic-hitung", slug: "hitung-simulasi", label: "Hitungan Simulasi",
        coverageLabel: "Pengayaan", competency: "Menghitung harga akhir setelah potongan persen",
        indicatorId: "fixture-indikator-hitung", indicatorLabel: "Hitung potongan persen dari harga awal",
        lesson: lesson("Hitungan Simulasi: Potongan Persen", "Menghitung harga akhir setelah potongan persen",
          "Penjelasan orisinal sintetis: potongan adalah persen dikali harga awal; harga akhir adalah harga awal dikurangi potongan. Bedakan besar potongan dari harga akhir — keduanya sering tertukar."),
      },
      {
        id: "fixture-topic-logika", slug: "logika-simulasi", label: "Logika Simulasi",
        coverageLabel: "Pengayaan", competency: "Melanjutkan barisan bilangan berpola tetap",
        indicatorId: "fixture-indikator-logika", indicatorLabel: "Tentukan suku berikutnya dari selisih tetap",
        lesson: lesson("Logika Simulasi: Barisan Selisih Tetap", "Melanjutkan barisan bilangan berpola tetap",
          "Penjelasan orisinal sintetis: periksa selisih antar suku terlebih dahulu. Bila selisih tetap, suku berikutnya adalah suku terakhir ditambah selisih itu."),
      },
      {
        id: "fixture-topic-kosong", slug: "topik-kosong-simulasi", label: "Topik Kosong Simulasi",
        coverageLabel: "Pengayaan", competency: "Mengenali status stok soal yang belum tersedia",
        indicatorId: "fixture-indikator-kosong", indicatorLabel: "—",
        lesson: lesson("Topik Kosong Simulasi: Materi Tanpa Stok", "Mengenali status stok soal yang belum tersedia",
          "Penjelasan orisinal sintetis: topik ini sengaja tidak memiliki soal fixture. Materinya tetap dapat dibaca; latihan menampilkan jumlah tersedia yang sebenarnya (0) dan menyarankan topik alternatif."),
      },
      {
        id: "fixture-topic-arsip", slug: "arsip-simulasi", label: "Arsip Simulasi",
        coverageLabel: "Referensi historis", competency: "Membaca label referensi historis",
        indicatorId: "fixture-indikator-arsip", indicatorLabel: "—",
        lesson: null, // materi belum tersedia — keadaan kosong yang disengaja
      },
    ],
  },
  {
    trackId: "fixture-track-b",
    revisionId: "fixture-track-b-1",
    code: "FIXTURE-B",
    title: "Profil Fixture Sintetis B (umum)",
    profileLabel: "Fixture sintetis — 100 soal, 90 menit",
    questionCount: 100,
    durationSeconds: 90 * 60,
    dominantCalc: false,
    topics: [
      {
        id: "fixture-topic-umum-b", slug: "umum-simulasi-b", label: "Umum Simulasi B",
        coverageLabel: "Pengayaan", competency: "Menghitung kapasitas proses pada laju tetap",
        indicatorId: "fixture-indikator-umum-b", indicatorLabel: "Hitung kapasitas dari laju dan waktu",
        lesson: lesson("Umum Simulasi B: Kapasitas", "Menghitung kapasitas proses pada laju tetap",
          "Penjelasan orisinal sintetis untuk profil B: kapasitas adalah laju dikali durasi. Profil B adalah profil fixture kedua untuk menguji pemisahan stok antar profil."),
      },
      {
        id: "fixture-topic-layanan-b", slug: "layanan-simulasi-b", label: "Layanan Simulasi B",
        coverageLabel: "Pengayaan", competency: "Melanjutkan barisan bilangan berpola tetap",
        indicatorId: "fixture-indikator-layanan-b", indicatorLabel: "Tentukan suku berikutnya dari selisih tetap",
        lesson: null,
      },
    ],
  },
];

interface Entry { text: string; rationale: string; correct?: boolean }

const IDS: SkbOptionId[] = ["a", "b", "c", "d", "e"];

function build(
  base: Omit<SkbQuestion, "options" | "answerOptionId" | "rationales">,
  entries: Entry[],
  rotate: number,
): SkbQuestion {
  const n = entries.length;
  const rotated = entries.map((_, i) => entries[(i + rotate) % n]);
  const options = rotated.map((e, i) => ({ id: IDS[i], text: e.text }));
  const answerOptionId = IDS[rotated.findIndex((e) => e.correct)];
  const rationales = Object.fromEntries(rotated.map((e, i) => [IDS[i], e.rationale]));
  return { ...base, options, answerOptionId, rationales };
}

function capacity(track: FixtureTrack, topic: FixtureTopic, seq: number, rate: number, hours: number, split: "learning" | "simulation"): FixtureItem {
  const total = rate * hours;
  const entries: Entry[] = [
    { text: String(rate), rationale: "Hanya untuk 1 jam." },
    { text: String(rate + hours), rationale: "Laju dan waktu dijumlahkan, bukan dikalikan." },
    { text: String(rate * (hours - 1)), rationale: `Untuk ${hours - 1} jam.` },
    { text: String(total), rationale: "Laju dikali waktu.", correct: true },
    { text: String(rate * (hours + 1)), rationale: `Untuk ${hours + 1} jam.` },
  ];
  return {
    split,
    question: build(
      {
        schemaVersion: "skb-question.v1",
        id: `fixture-${track.code.toLowerCase()}-${split === "simulation" ? "sim" : "lat"}-${topic.slug}-${seq}`,
        revision: 1,
        familyId: `fixture-fam-${track.code.toLowerCase()}-${split}-${topic.slug}-${seq}`,
        trackRevisionId: track.revisionId,
        topicId: topic.id,
        indicatorId: topic.indicatorId,
        kind: "single_choice",
        stem: `Meja simulasi memproses ${rate} berkas tiap jam. Berapa berkas yang diproses dalam ${hours} jam pada laju tetap?`,
        optionOrder: "shuffle",
        explanation: `${rate} berkas/jam × ${hours} jam = ${total} berkas.`,
        difficulty: seq % 3 === 0 ? "easy" : seq % 3 === 1 ? "medium" : "hard",
        sourceRefs: [SRC],
        origin: "fixture",
      },
      entries,
      seq % 5,
    ),
  };
}

function percent(track: FixtureTrack, topic: FixtureTopic, seq: number, price: number, pct: number): FixtureItem {
  const disc = (price * pct) / 100;
  const pay = price - disc;
  const entries: Entry[] = [
    { text: String(price), rationale: "Harga awal tanpa potongan." },
    { text: String(disc), rationale: "Itu besar potongannya, bukan harga akhir." },
    { text: String(price - disc / 2), rationale: "Potongan hanya dihitung setengah." },
    { text: String(pay), rationale: "Harga awal dikurangi potongan penuh.", correct: true },
    { text: String(pay - disc), rationale: "Potongan diterapkan dua kali." },
  ];
  return {
    split: "learning",
    question: build(
      {
        schemaVersion: "skb-question.v1",
        id: `fixture-${track.code.toLowerCase()}-lat-${topic.slug}-${seq}`,
        revision: 1,
        familyId: `fixture-fam-${track.code.toLowerCase()}-learning-${topic.slug}-${seq}`,
        trackRevisionId: track.revisionId,
        topicId: topic.id,
        indicatorId: topic.indicatorId,
        kind: "single_choice",
        stem: `Harga awal satu paket simulasi Rp${price.toLocaleString("id-ID")}. Potongan ${pct}%. Berapa harga yang dibayar?`,
        optionOrder: "shuffle",
        explanation: `Potongan = ${pct}% × Rp${price.toLocaleString("id-ID")} = Rp${disc.toLocaleString("id-ID")}; harga bayar = Rp${price.toLocaleString("id-ID")} − Rp${disc.toLocaleString("id-ID")} = Rp${pay.toLocaleString("id-ID")}.`,
        difficulty: seq % 2 === 0 ? "medium" : "hard",
        sourceRefs: [SRC],
        origin: "fixture",
      },
      entries,
      (seq + 2) % 5,
    ),
  };
}

function sequence(track: FixtureTrack, topic: FixtureTopic, seq: number, start: number, diff: number, split: "learning" | "simulation"): FixtureItem {
  const next = start + 3 * diff;
  const entries: Entry[] = [
    { text: String(start + 2 * diff), rationale: "Itu suku ketiga, bukan suku berikutnya." },
    { text: String(next + 1), rationale: "Selisihnya meleset satu." },
    { text: String(next), rationale: "Selisih tetap ditambahkan ke suku terakhir.", correct: true },
    { text: String(start + 4 * diff), rationale: "Itu dua suku setelahnya." },
    { text: String(start + 5 * diff), rationale: "Itu tiga suku setelahnya." },
  ];
  return {
    split,
    question: build(
      {
        schemaVersion: "skb-question.v1",
        id: `fixture-${track.code.toLowerCase()}-${split === "simulation" ? "sim" : "lat"}-${topic.slug}-${seq}`,
        revision: 1,
        familyId: `fixture-fam-${track.code.toLowerCase()}-${split}-${topic.slug}-${seq}`,
        trackRevisionId: track.revisionId,
        topicId: topic.id,
        indicatorId: topic.indicatorId,
        kind: "single_choice",
        stem: `Barisan simulasi: ${start}, ${start + diff}, ${start + 2 * diff}, … Suku berikutnya adalah?`,
        optionOrder: "shuffle",
        explanation: `Selisih tetap ${diff}; suku berikutnya = ${start + 2 * diff} + ${diff} = ${next}.`,
        difficulty: seq % 3 === 0 ? "easy" : "medium",
        sourceRefs: [SRC],
        origin: "fixture",
      },
      entries,
      (seq + 1) % 5,
    ),
  };
}

/** Seluruh item fixture: stok latihan per topik A (12/6/10/0/0), cadangan
 * simulasi terpisah 80 untuk profil A dan 100 untuk profil B. */
export function buildFixtureItems(): FixtureItem[] {
  const items: FixtureItem[] = [];
  const [trackA, trackB] = FIXTURE_TRACKS;
  const [prosedur, hitung, logika] = trackA.topics;
  // Latihan profil A.
  for (let i = 0; i < 12; i++) items.push(capacity(trackA, prosedur, i + 1, 5 + i, 3 + (i % 4), "learning"));
  for (let i = 0; i < 6; i++) items.push(percent(trackA, hitung, i + 1, 200000 + i * 50000, [10, 15, 20, 25, 30, 40][i]));
  for (let i = 0; i < 10; i++) items.push(sequence(trackA, logika, i + 1, 2 + 3 * i, 2 + (i % 5), "learning"));
  // Cadangan simulasi profil A: 80 famili, tersebar di tiga topik, TERPISAH dari latihan.
  const simTopicsA = [prosedur, hitung, logika];
  for (let i = 0; i < 80; i++) {
    const topic = simTopicsA[i % 3];
    if (topic === hitung) items.push(sequence(trackA, topic, 100 + i, 7 + 2 * i, 3 + (i % 4), "simulation"));
    else if (topic === logika) items.push(sequence(trackA, topic, 100 + i, 4 + i, 2 + (i % 6), "simulation"));
    else items.push(capacity(trackA, topic, 100 + i, 6 + (i % 9), 3 + (i % 5), "simulation"));
  }
  // Cadangan simulasi profil B: 100 famili.
  const [umumB, layananB] = trackB.topics;
  for (let i = 0; i < 100; i++) {
    const topic = i % 2 === 0 ? umumB : layananB;
    if (topic === umumB) items.push(capacity(trackB, topic, 200 + i, 4 + (i % 11), 3 + (i % 4), "simulation"));
    else items.push(sequence(trackB, topic, 200 + i, 3 + 2 * i, 3 + (i % 5), "simulation"));
  }
  return items;
}
