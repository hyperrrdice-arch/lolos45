"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api, ApiError } from "@/lib/api-client";

interface TrackInfo {
  trackRevisionId: string; title: string; profileLabel: string; verificationStatus: string;
}
interface Target {
  id: string; trackTitle: string | null; positionName: string | null; agency: string | null;
  procurementYear: number | null; level: string | null; verificationStatus: string; isCurrent: boolean;
}

function verificationLabel(status: string): string {
  if (status === "verified") return "Terverifikasi";
  if (status === "verified_fixture") return "Fixture sintetis terverifikasi";
  return "Belum terverifikasi";
}

export default function SkbTargetPage() {
  const router = useRouter();
  const [tracks, setTracks] = useState<TrackInfo[]>([]);
  const [history, setHistory] = useState<Target[]>([]);
  const [selected, setSelected] = useState<string>("");
  const [manual, setManual] = useState({ procurementYear: "", agency: "", positionName: "", level: "", differentiator: "", announcementUrl: "" });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api<{ tracks: TrackInfo[]; history: Target[] }>("/skb/target")
      .then(({ tracks: tr, history: h }) => { setTracks(tr); setHistory(h); })
      .catch(() => setError("Data target gagal dimuat."));
  }, []);

  async function submitTrack(e: React.FormEvent) {
    e.preventDefault();
    if (!selected) return;
    setBusy(true);
    setError(null);
    try {
      await api("/skb/target", { method: "PATCH", body: JSON.stringify({ trackRevisionId: selected }) });
      router.push("/skb");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Gagal menyimpan target");
      setBusy(false);
    }
  }

  async function submitManual(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api("/skb/target", {
        method: "PATCH",
        body: JSON.stringify({
          procurementYear: manual.procurementYear ? Number(manual.procurementYear) : undefined,
          agency: manual.agency || undefined,
          positionName: manual.positionName || undefined,
          level: manual.level || undefined,
          differentiator: manual.differentiator || undefined,
          announcementUrl: manual.announcementUrl || undefined,
        }),
      });
      router.push("/skb");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Gagal menyimpan target");
      setBusy(false);
    }
  }

  const field = (label: string, key: keyof typeof manual, type = "text") => (
    <label className="flex flex-col gap-1 text-sm">
      <span className="font-semibold">{label}</span>
      <input
        className="input"
        type={type}
        value={manual[key]}
        onChange={(e) => setManual((m) => ({ ...m, [key]: e.target.value }))}
      />
    </label>
  );

  return (
    <div>
      <header className="mb-6">
        <p className="page-eyebrow">SKB</p>
        <h1 className="page-title">Pilih target SKB</h1>
        <p className="page-subtitle">
          Target dibentuk dari tahun pengadaan, instansi, nama jabatan resmi, dan jenjang. Simpan hanya metadata
          publik — jangan masukkan NIK atau sandi SSCASN.
        </p>
      </header>

      {error && <p role="alert" className="card mb-4 px-4 py-3 text-sm font-semibold text-[var(--danger)]">{error}</p>}

      <form onSubmit={submitTrack} className="card flex flex-col gap-3 p-5">
        <h2 className="font-bold">Profil terbit</h2>
        {tracks.length === 0 && <p className="text-sm muted">Belum ada profil terbit.</p>}
        {tracks.map((t) => (
          <label key={t.trackRevisionId} className="card flex cursor-pointer items-center gap-3 p-3">
            <input type="radio" name="track" value={t.trackRevisionId} checked={selected === t.trackRevisionId} onChange={() => setSelected(t.trackRevisionId)} />
            <span className="flex-1 text-sm"><strong>{t.title}</strong> — {t.profileLabel}</span>
            <span className="chip">{verificationLabel(t.verificationStatus)}</span>
          </label>
        ))}
        <button type="submit" className="btn btn-primary" disabled={busy || !selected}>Pakai profil ini</button>
      </form>

      <form onSubmit={submitManual} className="card mt-4 flex flex-col gap-3 p-5">
        <h2 className="font-bold">Target manual</h2>
        <p className="text-sm muted">
          Target manual tersimpan sebagai <strong>belum terverifikasi</strong>. Status verifikasi tidak bisa
          ditetapkan dari formulir ini — profil tertaut menentukan statusnya.
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          {field("Tahun pengadaan", "procurementYear", "number")}
          {field("Instansi", "agency")}
          {field("Nama jabatan resmi", "positionName")}
          {field("Jenjang", "level")}
          {field("Pembeda (kode formasi/unit/pendidikan)", "differentiator")}
          {field("Tautan pengumuman (opsional)", "announcementUrl", "url")}
        </div>
        <button type="submit" className="btn btn-ghost" disabled={busy}>Simpan target manual</button>
      </form>

      {history.length > 0 && (
        <section className="card mt-4 p-5" aria-labelledby="skb-history">
          <h2 id="skb-history" className="font-bold">Riwayat target</h2>
          <ul className="mt-2 flex flex-col gap-2 text-sm">
            {history.map((t) => (
              <li key={t.id} className="flex flex-wrap items-center gap-2">
                <span className="flex-1">
                  {t.trackTitle ?? t.positionName ?? "Target manual"}
                  {t.agency ? ` · ${t.agency}` : ""}{t.procurementYear ? ` · ${t.procurementYear}` : ""}
                  {t.isCurrent ? " · target saat ini" : ""}
                </span>
                <span className="chip">{verificationLabel(t.verificationStatus)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
