"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api, ApiError } from "@/lib/api-client";

interface Profile { startDate: string; examDate: string | null; dailyMinutes: number; targetTotal: number; targetSection: Record<string, number>; thresholdKind: string }

export default function SettingsPage() {
  const router = useRouter();
  const [p, setP] = useState<Profile | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => { api<{ profile: Profile }>("/profile").then((r) => setP(r.profile)).catch(() => undefined); }, []);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!p) return;
    setBusy(true);
    try {
      await api("/profile", { method: "PATCH", body: JSON.stringify(p) });
      setMsg("Pengaturan tersimpan.");
    } catch (err) {
      setMsg(err instanceof ApiError ? err.message : "Gagal menyimpan");
    } finally { setBusy(false); }
  }

  async function logout() {
    await api("/auth/logout", { method: "POST" }).catch(() => undefined);
    router.push("/login");
  }

  if (!p) return <p>Memuat pengaturan…</p>;
  return (
    <div>
      <h1 className="text-2xl font-extrabold">Pengaturan</h1>
      <form onSubmit={save} className="card mt-4 p-5">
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
        {msg && <p className="mt-3 text-sm" role="status">{msg}</p>}
        <button className="btn btn-primary mt-4" disabled={busy}>{busy ? "Menyimpan…" : "Simpan"}</button>
      </form>
      <section className="card mt-4 p-5">
        <h2 className="font-bold">Data & cadangan</h2>
        <p className="text-sm" style={{ color: "var(--muted)" }}>Cadangan database dibuat pemilik lewat perintah server <code>npm run backup</code> dan diverifikasi dengan <code>npm run restore:verify</code>. Lihat RUNBOOK.</p>
        <button className="btn btn-ghost mt-3" onClick={logout}>Keluar dari akun</button>
      </section>
    </div>
  );
}
