"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api, ApiError } from "@/lib/api-client";
import { Icon } from "@/components/Icon";

interface Profile { startDate: string; examDate: string | null; dailyMinutes: number; targetTotal: number; targetSection: Record<string, number>; thresholdKind: string }

export default function SettingsPage() {
  const router = useRouter();
  const [p, setP] = useState<Profile | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api<{ profile: Profile }>("/profile")
      .then(({ profile }) => setP(profile))
      .catch((err) => setError(err instanceof ApiError ? err.message : "Profil belum bisa dimuat."));
  }, []);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!p) return;
    setBusy(true);
    setError(null);
    setMsg(null);
    try {
      const { startDate, examDate, dailyMinutes, targetTotal, targetSection, thresholdKind } = p;
      await api("/profile", {
        method: "PATCH",
        body: JSON.stringify({ startDate, examDate, dailyMinutes, targetTotal, targetSection, thresholdKind }),
      });
      setMsg("Pengaturan tersimpan.");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Gagal menyimpan");
    } finally { setBusy(false); }
  }

  async function logout() {
    await api("/auth/logout", { method: "POST" }).catch(() => undefined);
    router.push("/login");
  }

  if (!p) return error ? <p role="alert" className="card p-5 text-[var(--danger)]">{error}</p> : <p role="status" className="muted">Memuat pengaturan…</p>;
  return (
    <div className="mx-auto max-w-3xl">
      <header className="mb-6">
        <h1 className="page-title">Pengaturan</h1>
        <p className="page-subtitle mt-2">Atur tanggal, waktu belajar, dan target latihan.</p>
      </header>
      <form onSubmit={save} className="card p-5 sm:p-7">
        <h2 className="mb-4 flex items-center gap-2 text-lg font-bold"><span className="icon-tile"><Icon name="calendar" /></span> Rencana belajar</h2>
        <label className="block text-sm font-semibold" htmlFor="start">Tanggal mulai</label>
        <input id="start" type="date" className="input mt-1" value={p.startDate} onChange={(e) => setP({ ...p, startDate: e.target.value })} />
        <label className="block text-sm font-semibold mt-4" htmlFor="exam">Tanggal ujian (opsional)</label>
        <input id="exam" type="date" className="input mt-1" value={p.examDate ?? ""} onChange={(e) => setP({ ...p, examDate: e.target.value || null })} />
        <label className="block text-sm font-semibold mt-4" htmlFor="minutes">Menit per hari (30–300)</label>
        <input id="minutes" type="number" min={30} max={300} className="input mt-1 tnum" value={p.dailyMinutes} onChange={(e) => setP({ ...p, dailyMinutes: Number(e.target.value) })} />
        <label className="block text-sm font-semibold mt-4" htmlFor="target">Target total (0–550)</label>
        <input id="target" type="number" min={0} max={550} className="input mt-1 tnum" value={p.targetTotal} onChange={(e) => setP({ ...p, targetTotal: Number(e.target.value) })} />
        <label className="block text-sm font-semibold mt-4" htmlFor="kind">Jenis ambang batas</label>
        <select id="kind" className="input mt-1" value={p.thresholdKind} onChange={(e) => setP({ ...p, thresholdKind: e.target.value })}>
          <option value="general">Umum (65/80/166)</option>
          <option value="cumlaude_diaspora">Cum laude / diaspora (≥311, TIU ≥85)</option>
          <option value="disability_papua">Disabilitas / Papua (≥286, TIU ≥60)</option>
          <option value="athlete">Olahragawan berprestasi</option>
        </select>
        {error && <p className="mt-4 text-sm text-[var(--danger)]" role="alert">{error}</p>}
        {msg && <p className="mt-4 text-sm text-[var(--forest)]" role="status">{msg}</p>}
        <button className="btn btn-primary mt-4" disabled={busy}>{busy ? "Menyimpan…" : "Simpan"}</button>
      </form>
      <section className="card mt-4 p-5 sm:p-7">
        <h2 className="mb-2 flex items-center gap-2 text-lg font-bold"><span className="icon-tile"><Icon name="shield" /></span> Data dan cadangan</h2>
        <p className="text-sm" style={{ color: "var(--muted)" }}>Cadangan database dibuat pemilik lewat perintah server <code>npm run backup</code> dan diverifikasi dengan <code>npm run restore:verify</code>. Lihat RUNBOOK.</p>
        <button className="btn btn-ghost mt-3" onClick={logout}>Keluar dari akun</button>
      </section>
    </div>
  );
}
