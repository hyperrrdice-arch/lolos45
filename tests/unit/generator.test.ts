import { describe, it, expect } from "vitest";
import { buildAll, gens } from "../../scripts/data/generate";
import { mulberry32, hashSeed } from "../../src/domain/learning/rng";
import { validateQuestion, type Question } from "../../src/lib/contracts/question";

// Uji solver independen (Brief v1.1 F2 + PRD D07): kunci generator tidak dipercaya —
// setiap tipe diselesaikan ulang dari stem oleh solver yang terpisah dari generator,
// pada >=100 seed deterministik per tipe. Regresi bernama untuk 19 contoh audit:
// persen gen-tiu-hitung-001..012, kerja-bersama gen-tiu-cerita ganjil, rotasi analogi-005.

type Body = ReturnType<(typeof gens)[number]["make"]>;

function keyText(body: Body): string {
  const opt = body.options.find((o) => o.id === body.correctOptionId);
  if (!opt) throw new Error("kunci tidak ditemukan di opsi");
  return opt.text;
}

const DIRS = ["↑", "↗", "→", "↘", "↓", "↙", "←", "↖"];
const rot90cw = (x: string) => DIRS[(DIRS.indexOf(x) + 2) % 8];
const FILLED: Record<string, string> = { "○": "●", "●": "○", "□": "■", "■": "□", "△": "▲", "▲": "△" };

function solve(body: Body): string {
  const tag = body.tags[1];
  const stem = body.stem;
  if (tag === "persen") {
    const m = stem.match(/Berapakah (\d+)% dari (\d+)\?/)!;
    const p = Number(m[1]), base = Number(m[2]);
    expect((base * p) % 100, `persen harus eksak: ${p}% dari ${base}`).toBe(0);
    return String((base * p) / 100);
  }
  if (tag === "kerja-bersama") {
    const m = stem.match(/dalam (\d+) hari dan pekerja B dalam (\d+) hari/)!;
    const a = Number(m[1]), b = Number(m[2]);
    expect((a * b) % (a + b), `kerja bersama harus eksak: ${a}, ${b}`).toBe(0);
    return String((a * b) / (a + b));
  }
  if (tag === "diskon") {
    const m = stem.match(/Rp([\d.]+) mendapat diskon (\d+)%/)!;
    const price = Number(m[1].replace(/\./g, ""));
    const disc = Number(m[2]);
    const ans = (price * (100 - disc)) / 100;
    expect(Number.isInteger(ans)).toBe(true);
    return `Rp${ans.toLocaleString("id-ID")}`;
  }
  if (tag === "rasio") {
    const m = stem.match(/adalah (\d+) : (\d+)\. Jika besaran pertama bernilai (\d+)/)!;
    const a = Number(m[1]), b = Number(m[2]), A = Number(m[3]);
    expect((A * b) % a).toBe(0);
    return String((A * b) / a);
  }
  if (tag === "deret") {
    const seq = stem.replace(/, \.\.\.$/, "").split(", ").map(Number);
    const diffs = seq.slice(1).map((v, i) => v - seq[i]);
    if (diffs.every((d) => d === diffs[0])) return String(seq[4] + diffs[0]);
    const dd = diffs.slice(1).map((v, i) => v - diffs[i]);
    if (dd.every((d) => d === dd[0])) return String(seq[4] + diffs[3] + dd[0]);
    const r = seq[1] / seq[0];
    if (seq.every((v, i) => i === 0 || v === seq[i - 1] * r)) return String(seq[4] * r);
    throw new Error(`deret tak terpecahkan: ${stem}`);
  }
  if (tag === "pola") {
    const seq = stem.match(/: ([\d, ]+), \.\.\.$/)![1].split(", ").map(Number);
    const diffs = seq.slice(1).map((v, i) => v - seq[i]);
    const dd = diffs.slice(1).map((v, i) => v - diffs[i]);
    expect(dd.every((d) => d === 1)).toBe(true);
    return String(seq[4] + diffs[3] + 1);
  }
  if (tag === "urutan") {
    const names = stem.match(/berurutan: ([^.]+)\./)![1].split(", ");
    const cons = [...stem.matchAll(/(\p{L}+) tampil sebelum (\p{L}+)/gu)].map((m) => [m[1], m[2]]);
    const perms = (arr: string[]): string[][] =>
      arr.length <= 1 ? [arr] : arr.flatMap((v, i) => perms([...arr.slice(0, i), ...arr.slice(i + 1)]).map((p) => [v, ...p]));
    const sols = perms(names).filter((p) => cons.every(([x, y]) => p.indexOf(x) < p.indexOf(y)));
    expect(sols.length, "urutan harus unik").toBe(1);
    return sols[0][2];
  }
  if (tag === "silogisme") {
    const group = stem.match(/Sebagian pegawai adalah (.+?)\./)![1];
    const predicate = stem.match(new RegExp(`Semua ${group} (.+?)\\. Kesimpulan`))![1];
    return `Sebagian pegawai ${predicate}`;
  }
  if (body.topicId === "tiu.figural.serial") {
    const seq = stem.replace("Pola arah: ", "").replace(/ \.\.\.$/, "").split(" ");
    const idx = seq.map((a) => DIRS.indexOf(a));
    const steps = idx.slice(1).map((v, i) => (v - idx[i] + 8) % 8);
    expect(steps.every((s) => s === steps[0])).toBe(true);
    return DIRS[(idx[4] + steps[0]) % 8];
  }
  if (body.topicId === "tiu.figural.analogi") {
    const m = stem.match(/^(\S+) : (\S+) = (\S+) : \.\.\.$/)!;
    const [, A, B, C] = m;
    if (B === rot90cw(A)) return rot90cw(C);
    if (B === A + A) return C + C;
    if (FILLED[A] === B) return FILLED[C];
    throw new Error(`analogi tak terpecahkan: ${stem}`);
  }
  if (body.topicId === "tiu.figural.matriks") {
    const rows = stem.split("; ").map((r) => r.replace(/^.*baris \d: /, "").split(" | "));
    const glyph = rows[2][0][0];
    // Pola dibaca dari sel terakhir baris yang lengkap (baris 1 dan 2):
    // 3 bentuk = pola menaik (jawaban 3), 1 bentuk = pola menurun (jawaban 1).
    const lastCellCounts = [rows[0][2], rows[1][2]].map((c) => [...c].length);
    expect(lastCellCounts[0]).toBe(lastCellCounts[1]);
    return lastCellCounts[0] === 3 ? glyph.repeat(3) : glyph;
  }
  throw new Error(`tipe tak dikenal: ${body.topicId}/${tag}`);
}

describe("generator: solver independen pada >=100 seed per tipe (D07)", () => {
  for (const g of gens) {
    it(`${g.topicId}: 120 seed, kunci selalu sama dengan solver`, () => {
      for (let s = 0; s < 120; s++) {
        const rng = mulberry32(hashSeed(`uji-${g.topicId}-${s}`));
        const body = g.make(rng, s % g.count);
        expect(new Set(body.options.map((o) => o.text)).size).toBe(5);
        expect(keyText(body)).toBe(solve(body));
      }
    });
  }

  it("rotasi 90° CW benar untuk seluruh 8 arah (tabel independen)", () => {
    const expected: Record<string, string> = { "↑": "→", "↗": "↘", "→": "↓", "↘": "↙", "↓": "←", "↙": "↖", "←": "↑", "↖": "↗" };
    for (const [from, to] of Object.entries(expected)) expect(rot90cw(from)).toBe(to);
  });
});

describe("regresi 19 contoh audit Brief v1.1", () => {
  const bank = buildAll();
  const byId = new Map(bank.map((q) => [q.id, q]));
  const keyOf = (q: Question) => q.options.find((o) => o.id === q.correctOptionId)!.text;

  it("kasus audit asli memang tidak eksak: 29% dari 178 = 51,62 (kunci lama 52 salah)", () => {
    expect((178 * 29) % 100).not.toBe(0);
    expect(178 * 29 / 100).toBe(51.62);
  });

  it("gen-tiu-hitung-001..012: semua kunci persen eksak", () => {
    for (let i = 1; i <= 12; i++) {
      const q = byId.get(`gen-tiu-hitung-${String(i).padStart(3, "0")}`)!;
      const m = q.stem.match(/Berapakah (\d+)% dari (\d+)\?/)!;
      expect((Number(m[2]) * Number(m[1])) % 100).toBe(0);
      expect(keyOf(q)).toBe(String((Number(m[2]) * Number(m[1])) / 100));
      expect(validateQuestion(q).ok).toBe(true);
    }
  });

  it("gen-tiu-cerita-001/003/005/007/009/011: kerja bersama eksak bilangan bulat", () => {
    for (const i of [1, 3, 5, 7, 9, 11]) {
      const q = byId.get(`gen-tiu-cerita-${String(i).padStart(3, "0")}`)!;
      const m = q.stem.match(/dalam (\d+) hari dan pekerja B dalam (\d+) hari/)!;
      const a = Number(m[1]), b = Number(m[2]);
      expect((a * b) % (a + b)).toBe(0);
      expect(keyOf(q)).toBe(String((a * b) / (a + b)));
      expect(keyOf(q)).not.toContain(",");
    }
  });

  it("gen-tiu-figural-analogi-005: kunci rotasi adalah ↑, bukan ↓", () => {
    const q = byId.get("gen-tiu-figural-analogi-005")!;
    expect(q.stem).toContain("↑ : → = ← :");
    expect(keyOf(q)).toBe("↑");
  });
});
