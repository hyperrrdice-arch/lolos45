"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { api, ApiError } from "@/lib/api-client";

export default function OnboardingPage() {
  const router = useRouter();
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Jakarta" });
  const [startDate, setStartDate] = useState(today);
  const [examDate, setExamDate] = useState("");
  const [dailyMinutes, setDailyMinutes] = useState(150);
  const [targetTotal, setTargetTotal] = useState(470);
  const [twk, setTwk] = useState(120);
  const [tiu, setTiu] = useState(150);
  const [tkp, setTkp] = useState(200);
  const [thresholdKind, setThresholdKind] = useState("general");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const examBefore45 = examDate && startDate ? Math.round((new Date(examDate).getTime() - new Date(startDate).getTime()) / 86400000) + 1 < 45 : false;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api("/profile", {
        method: "PATCH",
        body: JSON.stringify({
          startDate,
          examDate: examDate || null,
          dailyMinutes,
          targetTotal,
          targetSection: { TWK: twk, TIU: tiu, TKP: tkp },
          thresholdKind,
        }),
      });
      router.push("/");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Gagal menyimpan profil");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto w-full max-w-xl px-5 py-10">
      <h1 className="text-2xl font-extrabold">Atur rencana belajarmu</h1>
      <p className="mt-1 text-sm" style={{ color: "var(--muted)" }}>
        Aturan yang dipakai: KepmenPANRB 674/2026 — 110 soal, 100 menit, ambang umum TWK 65 · TIU 80 · TKP 166. Target adalah sasaran latihanmu, bukan jaminan kelulusan.
      </p>
      <form onSubmit={submit} className="card mt-6 p-5">
        <label className="block text-sm font-semibold" htmlFor="start">Tanggal mulai (hari ke-1)</label>
        <input id="start" type="date" className="input mt-1" value={startDate} onChange={(e) => setStartDate(e.target.value)} required />
        <label className="block text-sm font-semibold mt-4" htmlFor="exam">Tanggal ujian (opsional)</label>
        <input id="exam" type="date" className="input mt-1" value={examDate} onChange={(e) => setExamDate(e.target.value)} />
        {examBefore45 && (
          <p role="alert" className="mt-2 text-sm font-medium" style={{ color: "var(--amber)" }}>
            Ujianmu lebih awal dari hari ke-45: rencana akan dipadatkan dan sebagian cakupan materi mungkin tidak selesai.
          </p>
        )}
        <label className="block text-sm font-semibold mt-4" htmlFor="minutes">Menit belajar per hari (30–300)</label>
        <input id="minutes" type="number" min={30} max={300} className="input mt-1 tnum" value={dailyMinutes} onChange={(e) => setDailyMinutes(Number(e.target.value))} required />
        <label className="block text-sm font-semibold mt-4" htmlFor="threshold">Jenis kebutuhan / ambang batas</label>
        <select id="threshold" className="input mt-1" value={thresholdKind} onChange={(e) => setThresholdKind(e.target.value)}>
          <option value="general">Umum (65/80/166)</option>
          <option value="cumlaude_diaspora">Cum laude / diaspora (total ≥311, TIU ≥85)</option>
          <option value="disability_papua">Disabilitas / Papua (total ≥286, TIU ≥60)</option>
          <option value="athlete">Olahragawan berprestasi (ambang mengikuti nilai terendah kelompok)</option>
        </select>
        <fieldset className="mt-4">
          <legend className="text-sm font-semibold">Target latihan (maks 550)</legend>
          <div className="mt-2 grid grid-cols-2 gap-3">
            <label className="text-sm">Total
              <input type="number" min={0} max={550} className="input mt-1 tnum" value={targetTotal} onChange={(e) => setTargetTotal(Number(e.target.value))} />
            </label>
            <label className="text-sm">TWK (maks 150)
              <input type="number" min={0} max={150} className="input mt-1 tnum" value={twk} onChange={(e) => setTwk(Number(e.target.value))} />
            </label>
            <label className="text-sm">TIU (maks 175)
              <input type="number" min={0} max={175} className="input mt-1 tnum" value={tiu} onChange={(e) => setTiu(Number(e.target.value))} />
            </label>
            <label className="text-sm">TKP (maks 225)
              <input type="number" min={0} max={225} className="input mt-1 tnum" value={tkp} onChange={(e) => setTkp(Number(e.target.value))} />
            </label>
          </div>
        </fieldset>
        {error && <p role="alert" className="mt-3 text-sm font-medium" style={{ color: "var(--danger)" }}>{error}</p>}
        <button className="btn btn-primary mt-5 w-full justify-center" disabled={busy}>{busy ? "Menyimpan…" : "Mulai hari ke-1: diagnostik"}</button>
      </form>
    </main>
  );
}
