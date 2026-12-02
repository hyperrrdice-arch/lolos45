"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { api, ApiError } from "@/lib/api-client";
import { Brand, Icon } from "@/components/Icon";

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
    <main className="mx-auto min-h-dvh w-full max-w-6xl px-5 py-7 sm:px-8 sm:py-10 lg:px-10">
      <header className="border-b border-[var(--border)] pb-6">
        <Brand />
      </header>
      <div className="mt-8 max-w-2xl sm:mt-10">
        <p className="page-eyebrow">Rencana 45 hari</p>
        <h1 className="page-title">Atur rencana belajarmu</h1>
        <p className="page-subtitle">Pilih jadwal, waktu belajar, dan target skor sebelum mulai diagnostik.</p>
      </div>
      <div className="mt-7 grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_19rem] lg:gap-7">
        <form onSubmit={submit} className="card min-w-0 divide-y divide-[var(--border)]" aria-label="Rencana belajar">
          <fieldset aria-labelledby="schedule-heading" className="min-w-0 p-5 sm:p-7">
            <h2 id="schedule-heading" className="mb-4 flex items-center gap-3 font-bold">
              <span className="icon-tile shrink-0" aria-hidden="true"><Icon name="calendar" /></span>
              Jadwal belajar
            </h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="min-w-0">
                <label className="block text-sm font-semibold" htmlFor="start">Tanggal mulai (hari ke-1)</label>
                <input id="start" type="date" className="input mt-2 min-w-0" value={startDate} onChange={(e) => setStartDate(e.target.value)} required />
              </div>
              <div className="min-w-0">
                <label className="block text-sm font-semibold" htmlFor="exam">Tanggal ujian (opsional)</label>
                <input id="exam" type="date" className="input mt-2 min-w-0" value={examDate} onChange={(e) => setExamDate(e.target.value)} />
                {examBefore45 && (
                  <p role="alert" className="mt-2 text-sm font-medium text-[var(--amber)]">
                    Waktu sampai ujian kurang dari 45 hari. Prioritaskan topik yang paling perlu dilatih.
                  </p>
                )}
              </div>
              <div className="min-w-0">
                <label className="block text-sm font-semibold" htmlFor="minutes">Menit belajar per hari (30–300)</label>
                <input id="minutes" type="number" min={30} max={300} className="input tnum mt-2" value={dailyMinutes} onChange={(e) => setDailyMinutes(Number(e.target.value))} required />
              </div>
              <div className="min-w-0">
                <label className="block text-sm font-semibold" htmlFor="threshold">Jenis kebutuhan / ambang batas</label>
                <select id="threshold" className="input mt-2 min-w-0" value={thresholdKind} onChange={(e) => setThresholdKind(e.target.value)}>
                  <option value="general">Umum (65/80/166)</option>
                  <option value="cumlaude_diaspora">Cum laude / diaspora (total ≥311, TIU ≥85)</option>
                  <option value="disability_papua">Disabilitas / Papua (total ≥286, TIU ≥60)</option>
                  <option value="athlete">Olahragawan berprestasi (ambang mengikuti nilai terendah kelompok)</option>
                </select>
              </div>
            </div>
          </fieldset>
          <fieldset aria-labelledby="goals-heading" className="min-w-0 p-5 sm:p-7">
            <h2 id="goals-heading" className="mb-4 flex items-center gap-3 font-bold">
              <span className="icon-tile shrink-0" aria-hidden="true"><Icon name="target" /></span>
              Target latihan (maks 550)
            </h2>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <label className="block text-sm font-medium">Total
                <input type="number" min={0} max={550} className="input tnum mt-2" value={targetTotal} onChange={(e) => setTargetTotal(Number(e.target.value))} />
              </label>
              <label className="block text-sm font-medium">TWK (maks 150)
                <input type="number" min={0} max={150} className="input tnum mt-2" value={twk} onChange={(e) => setTwk(Number(e.target.value))} />
              </label>
              <label className="block text-sm font-medium">TIU (maks 175)
                <input type="number" min={0} max={175} className="input tnum mt-2" value={tiu} onChange={(e) => setTiu(Number(e.target.value))} />
              </label>
              <label className="block text-sm font-medium">TKP (maks 225)
                <input type="number" min={0} max={225} className="input tnum mt-2" value={tkp} onChange={(e) => setTkp(Number(e.target.value))} />
              </label>
            </div>
          </fieldset>
          <div className="p-5 sm:p-7">
            {error && <p role="alert" className="mb-4 rounded-lg bg-red-50 px-3 py-2 text-sm font-medium text-[var(--danger)]">{error}</p>}
            <button type="submit" className="btn btn-primary min-h-11 w-full justify-center sm:w-auto" disabled={busy}>
              {busy ? "Menyimpan…" : "Mulai hari ke-1: diagnostik"}
              {!busy && <span aria-hidden="true"><Icon name="arrow" /></span>}
            </button>
          </div>
        </form>
        <aside className="card overflow-hidden" aria-labelledby="exam-rules">
          <div className="bg-[var(--tint)] p-5">
            <h2 id="exam-rules" className="font-bold">Acuan simulasi SKD</h2>
            <p className="muted mt-1 text-sm">110 soal · 100 menit</p>
          </div>
          <div className="p-5">
            <h3 className="muted text-sm font-medium">Ambang batas kebutuhan umum</h3>
            <dl className="mt-2 divide-y divide-[var(--border)] text-sm">
              <div className="flex justify-between py-2"><dt>TWK</dt><dd className="tnum font-semibold">65</dd></div>
              <div className="flex justify-between py-2"><dt>TIU</dt><dd className="tnum font-semibold">80</dd></div>
              <div className="flex justify-between py-2"><dt>TKP</dt><dd className="tnum font-semibold">166</dd></div>
            </dl>
            <a className="mt-3 inline-block text-sm font-semibold text-[var(--forest)] underline underline-offset-4" href="https://data-jdih.menpan.go.id/dokumen/2026kepmenpanrb674.pdf">
              KepmenPANRB 674/2026
            </a>
          </div>
        </aside>
      </div>
    </main>
  );
}
