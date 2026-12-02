import fs from "node:fs";
import { mulberry32, hashSeed } from "../../src/domain/learning/rng";
import { seededShuffle } from "../../src/domain/learning/rng";
import type { Question } from "../../src/lib/contracts/question";
import { validateQuestion } from "../../src/lib/contracts/question";

// Generator soal orisinal Lolos45 (PRD §5.3 fallback) — TIU deterministik.
// Setiap item dibuat dari parameter ber-seed; kunci dihitung solver independen di sini,
// dan opsi pengecoh diverifikasi berbeda dari kunci. Status: approved, reviewMethod deterministic_solver.
// Split: indeks kelipatan 3 -> holdout (belum pernah dilihat pemilik), sisanya learning.
type Gen = () => Omit<Question, "id" | "familyId" | "split" | "status" | "reviewMethod" | "schemaVersion" | "revision" | "ruleVersion" | "sourceRefs" | "media">;

const letters = ["a", "b", "c", "d", "e"] as const;

function buildOptions(rng: () => number, correct: string, distractors: string[], explanation: string): Pick<Question, "options" | "correctOptionId" | "optionRationales"> {
  const all = [correct, ...distractors];
  if (new Set(all).size !== 5) throw new Error(`Opsi tidak unik: ${all.join("|")}`);
  const shuffled = seededShuffle(all, Math.floor(rng() * 1e9));
  const correctIdx = shuffled.indexOf(correct);
  return {
    options: shuffled.map((text, i) => ({ id: letters[i], text })),
    correctOptionId: letters[correctIdx],
    optionRationales: Object.fromEntries(
      shuffled.map((text, i) => [letters[i], text === correct ? `Benar. ${explanation}` : `Bukan hasil yang benar. ${explanation}`]),
    ),
  };
}

function numDistractors(rng: () => number, answer: number, spread = [1, 2, 3, 5]): string[] {
  const out = new Set<string>();
  for (const s of spread) {
    let v = answer + (rng() > 0.5 ? s : -s) * Math.max(1, Math.round(Math.abs(answer) * 0.1));
    if (v === answer) v = answer + s;
    let guard = 0;
    while (out.has(String(v)) || v === answer) {
      v += s;
      if (++guard > 20) break;
    }
    out.add(String(v));
  }
  return [...out].slice(0, 4);
}

// Pasangan kerja-bersama yang sudah dipakai dalam satu larian buildAll —
// mencegah dua item identik (stem+opsi sama) dari pasangan yang terundi berulang.
// Direset di awal buildAll(); pemakaian ulang diizinkan setelah semua pasangan habis.
const usedWorkPairs = new Set<string>();

const gens: { topicId: string; count: number; make: (rng: () => number, idx: number) => ReturnType<Gen> }[] = [
  {
    topicId: "tiu.perbandingan",
    count: 12,
    make: (rng) => {
      const a = 2 + Math.floor(rng() * 6);
      const b = a + 1 + Math.floor(rng() * 6);
      const k = 2 + Math.floor(rng() * 7);
      const A = a * k;
      const B = b * k;
      const expl = `Rasio ${a}:${b} dengan pengali ${k}: nilai pertama ${A}, nilai kedua ${B}.`;
      return {
        section: "TIU", topicId: "tiu.perbandingan", tags: ["generator", "rasio"], difficulty: 1, estimatedSeconds: 60,
        stem: `Perbandingan dua besaran adalah ${a} : ${b}. Jika besaran pertama bernilai ${A}, besaran kedua bernilai ...`,
        explanation: expl, optionScores: null,
        ...buildOptions(rng, String(B), numDistractors(rng, B), expl),
      };
    },
  },
  {
    topicId: "tiu.hitung",
    count: 12,
    make: (rng) => {
      // Koreksi Brief v1.1 F2: hasil WAJIB eksak (tanpa pembulatan tersembunyi).
      // base kelipatan 20 dan p kelipatan 5 menjamin base*p habis dibagi 100.
      const p = 5 + 5 * Math.floor(rng() * 9); // 5..45
      const base = 40 + 20 * Math.floor(rng() * 9); // 40..200
      if ((base * p) % 100 !== 0) throw new Error(`Persen tidak eksak: ${p}% dari ${base}`);
      const answer = (base * p) / 100;
      const expl = `${p}% dari ${base} = ${base} × ${p}/100 = ${answer}.`;
      return {
        section: "TIU", topicId: "tiu.hitung", tags: ["generator", "persen"], difficulty: 1, estimatedSeconds: 45,
        stem: `Berapakah ${p}% dari ${base}?`,
        explanation: expl, optionScores: null,
        ...buildOptions(rng, String(answer), numDistractors(rng, answer), expl),
      };
    },
  },
  {
    topicId: "tiu.deret",
    count: 12,
    make: (rng, idx) => {
      const start = 2 + Math.floor(rng() * 20);
      const kind = idx % 3;
      let seq: number[];
      let next: number;
      let rule: string;
      if (kind === 0) {
        const d = 2 + Math.floor(rng() * 9);
        seq = Array.from({ length: 5 }, (_, i) => start + d * i);
        next = start + d * 5;
        rule = `beda tetap +${d}`;
      } else if (kind === 1) {
        const d1 = 1 + Math.floor(rng() * 4);
        const dd = 1 + Math.floor(rng() * 3);
        seq = [start];
        for (let i = 1; i < 5; i++) seq.push(seq[i - 1] + d1 + dd * (i - 1));
        next = seq[4] + d1 + dd * 4;
        rule = `beda bertambah ${dd} setiap langkah (mulai +${d1})`;
      } else {
        const r = 2 + Math.floor(rng() * 2);
        seq = Array.from({ length: 5 }, (_, i) => start * Math.pow(r, i));
        next = start * Math.pow(r, 5);
        rule = `dikalikan ${r} setiap langkah`;
      }
      const expl = `Pola: ${rule}. Suku berikutnya = ${next}.`;
      return {
        section: "TIU", topicId: "tiu.deret", tags: ["generator", "deret"], difficulty: 2, estimatedSeconds: 60,
        stem: `${seq.join(", ")}, ...`,
        explanation: expl, optionScores: null,
        ...buildOptions(rng, String(next), numDistractors(rng, next), expl),
      };
    },
  },
  {
    topicId: "tiu.cerita",
    count: 12,
    make: (rng, idx) => {
      if (idx % 2 === 0) {
        // Kerja bersama — Koreksi Brief v1.1 F2: pasangan dipilih agar a*b habis
        // dibagi (a+b), sehingga hasilnya bilangan bulat eksak tanpa pembulatan.
        // Konsumsi rng dijaga 2 panggilan (sama seperti versi lama) agar item
        // diskon pada indeks ganjil tidak berubah parameternya.
        const exactPairs: [number, number][] = [
          [3, 6], [4, 12], [6, 12], [5, 20], [8, 24], [10, 15],
          [9, 18], [12, 24], [4, 20], [15, 30], [6, 30], [14, 14 + 7],
        ].filter(([x, y]) => (x * y) % (x + y) === 0 && x !== y) as [number, number][];
        const pick = Math.floor(rng() * exactPairs.length);
        rng(); // panggilan kedua diserap demi stabilitas aliran rng item berikutnya
        let pairIdx = pick % exactPairs.length;
        while (usedWorkPairs.has(exactPairs[pairIdx].join("/")) && usedWorkPairs.size < exactPairs.length) {
          pairIdx = (pairIdx + 1) % exactPairs.length;
        }
        const [a, b] = exactPairs[pairIdx];
        usedWorkPairs.add(`${a}/${b}`);
        if ((a * b) % (a + b) !== 0) throw new Error(`Kerja bersama tidak eksak: ${a}, ${b}`);
        const together = (a * b) / (a + b);
        const answer = String(together);
        const expl = `Laju gabungan = 1/${a} + 1/${b} = ${(a + b)}/${a * b} bagian per hari, sehingga selesai dalam ${a * b}/${a + b} = ${answer} hari.`;
        const dset = new Set<string>();
        for (const cand of [a, b, a + b, together + 2, together - 1, together + 5, a + b + 3]) {
          const s = String(cand);
          if (cand > 0 && s !== answer) dset.add(s);
          if (dset.size === 4) break;
        }
        if (dset.size !== 4) throw new Error(`Pengecoh kerja-bersama tidak cukup unik untuk ${a}, ${b}`);
        return {
          section: "TIU", topicId: "tiu.cerita", tags: ["generator", "kerja-bersama"], difficulty: 2, estimatedSeconds: 90,
          stem: `Pekerja A menyelesaikan suatu pekerjaan dalam ${a} hari dan pekerja B dalam ${b} hari. Jika bekerja bersama, pekerjaan selesai dalam ... hari.`,
          explanation: expl, optionScores: null,
          ...buildOptions(rng, answer, [...dset], expl),
        };
      }
      const price = (10 + Math.floor(rng() * 40)) * 10000;
      const disc = [10, 15, 20, 25, 30][Math.floor(rng() * 5)];
      const answer = (price * (100 - disc)) / 100;
      const expl = `Harga setelah diskon ${disc}% = Rp${price.toLocaleString("id-ID")} × ${100 - disc}% = Rp${answer.toLocaleString("id-ID")}.`;
      const candNums = [price - answer, price, Math.round(answer * 0.9), answer + price / 20, Math.round(answer * 1.1)];
      const distractors: string[] = [];
      for (const n of candNums) {
        const s = `Rp${n.toLocaleString("id-ID")}`;
        if (n !== answer && !distractors.includes(s)) distractors.push(s);
        if (distractors.length === 4) break;
      }
      let extra = 5000;
      while (distractors.length < 4) {
        const s = `Rp${(answer + extra).toLocaleString("id-ID")}`;
        if (!distractors.includes(s)) distractors.push(s);
        extra += 5000;
      }
      return {
        section: "TIU", topicId: "tiu.cerita", tags: ["generator", "diskon"], difficulty: 1, estimatedSeconds: 75,
        stem: `Sebuah barang berharga Rp${price.toLocaleString("id-ID")} mendapat diskon ${disc}%. Harga yang dibayar adalah ...`,
        explanation: expl, optionScores: null,
        ...buildOptions(rng, `Rp${answer.toLocaleString("id-ID")}`, distractors, expl),
      };
    },
  },
  {
    topicId: "tiu.silogisme",
    count: 9,
    make: (rng, idx) => {
      const groups: [string, string, string][] = [
        ["auditor", "memahami standar mutu", "Sebagian pegawai adalah auditor. Semua auditor memahami standar mutu."],
        ["arsiparis", "mengikuti pelatihan digital", "Sebagian pegawai adalah arsiparis. Semua arsiparis mengikuti pelatihan digital."],
        ["petugas lapangan", "memiliki sertifikat K3", "Sebagian pegawai adalah petugas lapangan. Semua petugas lapangan memiliki sertifikat K3."],
        ["bendahara", "memahami aturan perbendaharaan", "Sebagian pegawai adalah bendahara. Semua bendahara memahami aturan perbendaharaan."],
        ["analis data", "menguasai pengolahan data", "Sebagian pegawai adalah analis data. Semua analis data menguasai pengolahan data."],
        ["petugas loket", "mengikuti pelatihan pelayanan prima", "Sebagian pegawai adalah petugas loket. Semua petugas loket mengikuti pelatihan pelayanan prima."],
        ["pengelola arsip", "memahami klasifikasi arsip", "Sebagian pegawai adalah pengelola arsip. Semua pengelola arsip memahami klasifikasi arsip."],
        ["operator sistem", "memahami keamanan informasi", "Sebagian pegawai adalah operator sistem. Semua operator sistem memahami keamanan informasi."],
        ["pemeriksa", "mengikuti kode etik pemeriksaan", "Sebagian pegawai adalah pemeriksa. Semua pemeriksa mengikuti kode etik pemeriksaan."],
      ];
      const [part, predicate, premises] = groups[idx % groups.length];
      const expl = `Himpunan ${part} berada sebagian di dalam pegawai dan seluruhnya termasuk kelompok yang "${predicate}", sehingga sebagian pegawai pasti ${predicate}. Kesimpulan lain menambahkan fakta di luar premis.`;
      const correctText = `Sebagian pegawai ${predicate}`;
      return {
        section: "TIU", topicId: "tiu.silogisme", tags: ["generator", "silogisme"], difficulty: 2, estimatedSeconds: 75,
        stem: `${premises} Kesimpulan yang pasti benar adalah ...`,
        explanation: expl, optionScores: null,
        ...buildOptions(rng, correctText, [
          `Semua pegawai adalah ${part}`,
          `Tidak ada pegawai yang termasuk himpunan terkait`,
          `Semua ${part} adalah pegawai senior`,
          `Sebagian ${part} tidak termasuk himpunan terkait`,
        ], expl),
      };
    },
  },
  {
    topicId: "tiu.induktif",
    count: 6,
    make: (rng, idx) => {
      const base = 3 + idx * 4 + Math.floor(rng() * 3);
      const seq = [base, base + 3, base + 7, base + 12, base + 18];
      const next = base + 25;
      const expl = `Selisih bertambah: +3, +4, +5, +6, lalu +7. Suku berikutnya ${seq[4]} + 7 = ${next}.`;
      return {
        section: "TIU", topicId: "tiu.induktif", tags: ["generator", "pola"], difficulty: 2, estimatedSeconds: 60,
        stem: `Berdasarkan pola dari data berikut, nilai berikutnya yang paling mungkin adalah: ${seq.join(", ")}, ...`,
        explanation: expl, optionScores: null,
        ...buildOptions(rng, String(next), numDistractors(rng, next), expl),
      };
    },
  },
  {
    topicId: "tiu.analitis",
    count: 6,
    make: (rng, idx) => {
      // Urutan 4 orang dengan batasan; diverifikasi unik lewat enumerasi permutasi (solver independen di generator).
      const nameSets = [
        ["Andi", "Bima", "Citra", "Dewi"],
        ["Eka", "Fajar", "Gita", "Hadi"],
        ["Intan", "Joko", "Kirana", "Lukman"],
        ["Maya", "Nino", "Oscar", "Putri"],
        ["Raka", "Sinta", "Tono", "Umar"],
        ["Vina", "Wahyu", "Yoga", "Zahra"],
      ];
      const names = nameSets[idx % nameSets.length];
      const perm = seededShuffle(names, hashSeed(`analitis-${idx}`));
      const constraints: string[] = [];
      // Rantai penuh menjamin urutan unik (diverifikasi enumerasi di bawah).
      const chain: [string, string][] = [
        [perm[0], perm[1]],
        [perm[1], perm[2]],
        [perm[2], perm[3]],
        [perm[0], perm[3]],
      ];
      const pairs = seededShuffle(chain, hashSeed(`analitis-order-${idx}`));
      for (const [x, y] of pairs) constraints.push(`${x} tampil sebelum ${y}`);
      const perms = (arr: string[]): string[][] => (arr.length <= 1 ? [arr] : arr.flatMap((v, i) => perms([...arr.slice(0, i), ...arr.slice(i + 1)]).map((p) => [v, ...p])));
      const ok = (p: string[]) => pairs.every(([x, y]) => p.indexOf(x) < p.indexOf(y));
      const solutions = perms(names).filter(ok);
      if (solutions.length !== 1) throw new Error(`Analitis idx ${idx}: solusi tidak unik (${solutions.length})`);
      const asked = perm[2];
      const expl = `Satu-satunya urutan yang memenuhi semua batasan adalah ${perm.join(", ")}. Jadi yang tampil ketiga adalah ${asked}.`;
      return {
        section: "TIU", topicId: "tiu.analitis", tags: ["generator", "urutan"], difficulty: 2, estimatedSeconds: 90,
        stem: `Empat peserta tampil berurutan: ${names.join(", ")}. Batasan: ${constraints.join("; ")}. Siapa yang tampil pada urutan ketiga?`,
        explanation: expl, optionScores: null,
        ...buildOptions(rng, asked, names.filter((n) => n !== asked).concat(["Tidak dapat ditentukan"]).slice(0, 4), expl),
      };
    },
  },
  {
    topicId: "tiu.figural.serial",
    count: 6,
    make: (rng, idx) => {
      const arrows = ["↑", "↗", "→", "↘", "↓", "↙", "←", "↖"];
      const start = Math.floor(rng() * 8);
      const step = idx % 2 === 0 ? 1 : 2;
      const seq = Array.from({ length: 5 }, (_, i) => arrows[(start + step * i) % 8]);
      const next = arrows[(start + step * 5) % 8];
      const expl = `Setiap langkah panah berputar ${step * 45}° searah jarum jam. Setelah ${seq[4]} berikutnya adalah ${next}.`;
      const others = arrows.filter((a) => a !== next).slice(0, 4);
      return {
        section: "TIU", topicId: "tiu.figural.serial", tags: ["generator", "figural"], difficulty: 1, estimatedSeconds: 45,
        stem: `Pola arah: ${seq.join(" ")} ...`,
        explanation: expl, optionScores: null,
        ...buildOptions(rng, next, others, expl),
      };
    },
  },
  {
    topicId: "tiu.figural.analogi",
    count: 6,
    make: (rng, idx) => {
      // Tabel arah independen untuk rotasi (Brief v1.1 F2): indeks +2 pada roda
      // arah = rotasi 90° searah jarum jam. Kunci rotasi dihitung dari tabel ini,
      // bukan ditulis tangan — pasangan lama ↑:→ = ←:↓ salah (yang benar ↑).
      const dirs = ["↑", "↗", "→", "↘", "↓", "↙", "←", "↖"];
      const rot90cw = (x: string) => dirs[(dirs.indexOf(x) + 2) % 8];
      const rotationPair: [string, string, string, string, string] = ["↑", rot90cw("↑"), "←", rot90cw("←"), "panah berputar 90° searah jarum jam"];
      const pairs: [string, string, string, string, string][] = [
        ["○", "●", "□", "■", "bentuk kosong menjadi terisi penuh"],
        ["△", "▲", "○", "●", "bentuk kosong menjadi terisi penuh"],
        ["□", "■", "△", "▲", "bentuk kosong menjadi terisi penuh"],
        ["●", "○", "■", "□", "bentuk terisi menjadi kosong (kebalikan)"],
        rotationPair,
        ["○", "○○", "△", "△△", "jumlah bentuk menjadi dua kali lipat"],
      ];
      const [a, b, c, d, rule] = pairs[idx % pairs.length];
      const expl = `Hubungannya: ${rule}. Maka ${c} menjadi ${d}.`;
      const pool = ["◇", "⬟", "◎", a, b, c, "☆"];
      const distractors = pool.filter((x) => x !== d && x !== "") .filter((x, i, arr) => arr.indexOf(x) === i).slice(0, 4);
      return {
        section: "TIU", topicId: "tiu.figural.analogi", tags: ["generator", "figural"], difficulty: 1, estimatedSeconds: 45,
        stem: `${a} : ${b} = ${c} : ...`,
        explanation: expl, optionScores: null,
        ...buildOptions(rng, d, distractors, expl),
      };
    },
  },
  {
    topicId: "tiu.figural.matriks",
    count: 6,
    make: (rng, idx) => {
      const shapes = ["○", "□", "△", "◇", "☆", "⬟"];
      const s = shapes[idx % shapes.length];
      const t = shapes[(idx + 2) % shapes.length];
      const u = shapes[(idx + 4) % shapes.length];
      const down = idx >= 3;
      const cell = (ch: string, n: number) => ch.repeat(n);
      const expl = down
        ? `Setiap baris berkurang satu bentuk dari kiri ke kanan: baris ketiga berakhir pada satu ${u}.`
        : `Setiap baris menambah satu bentuk yang sama: baris ketiga harus ${u}${u}${u}.`;
      const answer = down ? u : `${u}${u}${u}`;
      const distractors = down ? [`${u}${u}`, `${u}${u}${u}`, `${s}`, `${t}${t}`] : [`${u}${u}`, `${u}`, `${s}${s}${s}`, `${t}${t}`];
      return {
        section: "TIU", topicId: "tiu.figural.matriks", tags: ["generator", "figural"], difficulty: 2, estimatedSeconds: 60,
        stem: down
          ? `Matriks baris 1: ${cell(s, 3)} | ${cell(s, 2)} | ${s}; baris 2: ${cell(t, 3)} | ${cell(t, 2)} | ${t}; baris 3: ${cell(u, 3)} | ${cell(u, 2)} | ?`
          : `Matriks baris 1: ${s} | ${s}${s} | ${s}${s}${s}; baris 2: ${t} | ${t}${t} | ${t}${t}${t}; baris 3: ${u} | ${u}${u} | ?`,
        explanation: expl, optionScores: null,
        ...buildOptions(rng, answer, distractors, expl),
      };
    },
  },
];

export function buildAll(): Question[] {
  usedWorkPairs.clear();
  const out: Question[] = [];
  let counter = 0;
  for (const g of gens) {
    const rng = mulberry32(hashSeed(`gen-${g.topicId}`));
    for (let i = 0; i < g.count; i++) {
      counter++;
      const body = g.make(rng, i);
      const q: Question = {
        schemaVersion: 1,
        id: `gen-${g.topicId.replace("tiu.", "tiu-").replace(/\./g, "-")}-${String(i + 1).padStart(3, "0")}`,
        revision: 1,
        ...body,
        media: [],
        sourceRefs: [{ sourceId: "lolos45-original", locator: `generator ${g.topicId} #${i + 1}` }],
        familyId: `gen-family-${counter}`,
        split: counter % 3 === 0 ? "holdout" : "learning",
        status: "approved",
        reviewMethod: "deterministic_solver",
        ruleVersion: "skd-2026-674",
      };
      const v = validateQuestion(q);
      if (!v.ok) throw new Error(`Generator menghasilkan soal tidak valid ${q.id}: ${JSON.stringify(v.issues)}`);
      out.push(q);
    }
  }
  return out;
}

export { gens };

function main() {
  const out = buildAll();
  fs.writeFileSync("data/approved/generated-tiu.jsonl", out.map((q) => JSON.stringify(q)).join("\n") + "\n");
  const bySplit = out.reduce<Record<string, number>>((acc, q) => ((acc[q.split] = (acc[q.split] ?? 0) + 1), acc), {});
  console.log(JSON.stringify({ generated: out.length, bySplit }, null, 2));
}

if (process.argv[1] && process.argv[1].endsWith("generate.ts")) main();
