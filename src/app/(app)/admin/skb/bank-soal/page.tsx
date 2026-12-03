"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { api, ApiError } from "@/lib/api-client";

// Panel admin bank SKB (Brief Upgrade SKB F2): registry sumber, preview/commit
// impor skb-question.v1, antrean review, dan laporan kualitas. Mengikuti pola
// panel admin SKD; semua keputusan review tercatat atas nama admin sesi.
interface Source {
  id: string; title: string; publisher: string | null; docNumber: string | null; url: string | null;
  kind: string; licenseStatus: string; validityStatus: string; claimScope: string | null; status: string;
}
interface QRow { id: string; status: string; origin: string; topicLabel: string; split: string; stem: string; difficulty: string }
interface PreviewRow { index: number; id: string | null; status: string; issues: string[] }
interface Preview {
  runId: string; manifestHash: string; expiresAt: string;
  counts: { total: number; accepted: number; rejected: number; duplicates: number; conflicts: number; licenseUnclear: number };
  rows: PreviewRow[];
}
interface Quality {
  byStatus: { status: string; n: number }[];
  families: number;
  familiesByTopicSplit: { topicLabel: string; split: string; families: number }[];
  importRuns: { preview: number; committed: number; rowTotals: { total: number; accepted: number; rejected: number; duplicates: number; conflicts: number; licenseUnclear: number } };
  sources: { byLicense: { k: string; n: number }[]; byValidity: { k: string; n: number }[] };
  conditions: { approvedUsingHistorical: number; approvedUsingBlockedSource: number };
}

const EMPTY_SOURCE = { id: "", title: "", publisher: "", docNumber: "", url: "", kind: "regulation", licenseStatus: "reference_only", validityStatus: "current", claimScope: "", licenseEvidence: "", attribution: "" };

export default function AdminSkbBankPage() {
  const [sources, setSources] = useState<Source[]>([]);
  const [quality, setQuality] = useState<Quality | null>(null);
  const [status, setStatus] = useState("needs_review");
  const [rows, setRows] = useState<QRow[]>([]);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [split, setSplit] = useState("learning");
  const [reason, setReason] = useState("");
  const [newSource, setNewSource] = useState(EMPTY_SOURCE);
  const [error, setError] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  async function load() {
    try {
      const s = await api<{ sources: Source[] }>("/admin/skb/sources");
      setSources(s.sources);
      setQuality(await api<Quality>("/admin/skb/bank-quality"));
      const q = await api<{ questions: QRow[] }>(`/admin/skb/questions?status=${status}`);
      setRows(q.questions);
    } catch (e) { setError(e instanceof ApiError ? e.message : "Gagal memuat"); }
  }
  // eslint-disable-next-line react-hooks/exhaustive-deps -- load membaca status terbaru
  useEffect(() => { load(); }, [status]);

  async function onFile(file: File) {
    const text = await file.text();
    try {
      const r = await api<Preview>(`/admin/skb/imports/preview?split=${split}`, { method: "POST", body: text });
      setPreview(r);
      setMsg(null);
    } catch (e) { setMsg(e instanceof ApiError ? e.message : "Preview gagal"); }
  }

  async function commit() {
    if (!preview) return;
    try {
      const r = await api<{ inserted: number; skippedExisting: number; alreadyCommitted: boolean }>(`/admin/skb/imports/${preview.runId}/commit`, { method: "POST", body: "{}" });
      setMsg(r.alreadyCommitted
        ? "Preview ini sudah pernah di-commit; tidak ada penggandaan."
        : `Impor selesai: ${r.inserted} soal masuk sebagai needs_review, ${r.skippedExisting} duplikat dilewati.`);
      setPreview(null);
      load();
    } catch (e) { setMsg(e instanceof ApiError ? e.message : "Commit gagal"); }
  }

  async function review(id: string, verdict: string) {
    try {
      await api(`/admin/skb/questions/${id}/review`, {
        method: "PATCH",
        body: JSON.stringify({ verdict, method: "manual_admin", reason: reason || undefined }),
      });
      setMsg(`Soal ${id}: ${verdict}`);
      load();
    } catch (e) { setMsg(e instanceof ApiError ? e.message : "Gagal"); }
  }

  async function addSource() {
    try {
      await api("/admin/skb/sources", {
        method: "POST",
        body: JSON.stringify({
          ...newSource,
          publisher: newSource.publisher || undefined,
          docNumber: newSource.docNumber || undefined,
          url: newSource.url || undefined,
          claimScope: newSource.claimScope || undefined,
          licenseEvidence: newSource.licenseEvidence || undefined,
          attribution: newSource.attribution || undefined,
        }),
      });
      setMsg(`Sumber ${newSource.id} terdaftar.`);
      setNewSource(EMPTY_SOURCE);
      load();
    } catch (e) { setMsg(e instanceof ApiError ? e.message : "Gagal mendaftarkan sumber"); }
  }

  return (
    <div>
      <h1 className="text-2xl font-extrabold">Bank Soal SKB (Admin)</h1>
      <p className="mt-1 text-sm" style={{ color: "var(--muted)" }}>
        Registry sumber, impor <code>skb-question.v1</code>, review, dan laporan kualitas SKB. Untuk bank SKD lihat{" "}
        <Link className="underline" href="/admin/bank-soal">Bank Soal (SKD)</Link>.
      </p>
      {error && <p role="alert" className="mt-2 text-sm" style={{ color: "var(--danger)" }}>{error}</p>}
      {msg && <p className="mt-2 text-sm" role="status" style={{ color: "var(--forest)" }}>{msg}</p>}

      {quality && (
        <section className="card mt-4 p-4" aria-label="Kualitas bank SKB">
          <p className="text-sm">
            Status soal: {quality.byStatus.map((s) => `${s.status} ${s.n}`).join(" · ") || "kosong"} · Famili total {quality.families}
          </p>
          <p className="tnum mt-1 text-sm" style={{ color: "var(--muted)" }}>
            Famili approved per topik/split: {quality.familiesByTopicSplit.map((s) => `${s.topicLabel}/${s.split} ${s.families}`).join(" · ") || "belum ada"}
          </p>
          <p className="tnum mt-1 text-sm" style={{ color: "var(--muted)" }}>
            Impor ter-commit {quality.importRuns.committed} run · baris: total {quality.importRuns.rowTotals.total}, diterima {quality.importRuns.rowTotals.accepted},
            ditolak {quality.importRuns.rowTotals.rejected}, duplikat {quality.importRuns.rowTotals.duplicates}, konflik {quality.importRuns.rowTotals.conflicts},
            lisensi belum jelas {quality.importRuns.rowTotals.licenseUnclear}
          </p>
          {(quality.conditions.approvedUsingHistorical > 0 || quality.conditions.approvedUsingBlockedSource > 0) && (
            <p className="mt-1 text-sm" role="alert" style={{ color: "var(--danger)" }}>
              Perhatian: {quality.conditions.approvedUsingHistorical} soal approved merujuk sumber historis/superseded;{" "}
              {quality.conditions.approvedUsingBlockedSource} soal approved merujuk sumber rejected/unknown (seharusnya 0).
            </p>
          )}
        </section>
      )}

      <section className="card mt-4 p-4" aria-label="Registry sumber">
        <h2 className="font-bold">Registry Sumber</h2>
        <ul className="mt-2 flex flex-col gap-1 text-sm">
          {sources.map((s) => (
            <li key={s.id}>
              <code>{s.id}</code> — {s.title} · hak pakai <strong>{s.licenseStatus}</strong> · berlaku <strong>{s.validityStatus}</strong>
              {s.url ? <> · <a className="underline" href={s.url} target="_blank" rel="noreferrer">tautan</a></> : null}
            </li>
          ))}
          {sources.length === 0 && <li style={{ color: "var(--muted)" }}>Registry kosong.</li>}
        </ul>
        <div className="mt-3 grid gap-2">
          <div className="flex flex-wrap gap-2">
            <input className="input w-auto" aria-label="ID sumber" placeholder="id-sumber" value={newSource.id} onChange={(e) => setNewSource({ ...newSource, id: e.target.value })} />
            <input className="input flex-1" aria-label="Judul sumber" placeholder="Judul dokumen" value={newSource.title} onChange={(e) => setNewSource({ ...newSource, title: e.target.value })} />
          </div>
          <div className="flex flex-wrap gap-2">
            <input className="input flex-1" aria-label="URL sumber" placeholder="https://…" value={newSource.url} onChange={(e) => setNewSource({ ...newSource, url: e.target.value })} />
            <select className="input w-auto" aria-label="Status hak pakai" value={newSource.licenseStatus} onChange={(e) => setNewSource({ ...newSource, licenseStatus: e.target.value })}>
              <option value="reference_only">reference_only</option>
              <option value="private_import">private_import</option>
              <option value="redistributable">redistributable</option>
              <option value="unknown">unknown</option>
              <option value="rejected">rejected</option>
            </select>
            <select className="input w-auto" aria-label="Status berlaku" value={newSource.validityStatus} onChange={(e) => setNewSource({ ...newSource, validityStatus: e.target.value })}>
              <option value="current">current</option>
              <option value="historical">historical</option>
              <option value="superseded">superseded</option>
              <option value="unknown">unknown</option>
            </select>
            <button className="btn btn-primary" onClick={addSource} disabled={!newSource.id || !newSource.title}>Daftarkan sumber</button>
          </div>
        </div>
      </section>

      <section className="card mt-4 p-4" aria-label="Impor JSONL SKB">
        <h2 className="font-bold">Impor skb-question.v1 (JSONL, maks 10MB)</h2>
        <p className="text-sm" style={{ color: "var(--muted)" }}>
          Selalu preview dulu — setiap baris diberi status (diterima/ditolak/duplikat/konflik/lisensi belum jelas) dengan alasan.
          Soal yang diterima masuk sebagai <strong>needs_review</strong>; field status pada berkas tidak pernah menerbitkan soal.
        </p>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <label className="text-sm font-semibold" htmlFor="split">Split famili baru</label>
          <select id="split" className="input w-auto" value={split} onChange={(e) => setSplit(e.target.value)}>
            <option value="learning">learning (latihan)</option>
            <option value="simulation">simulation (cadangan simulasi)</option>
          </select>
          <input type="file" accept=".jsonl,.json" aria-label="Pilih berkas JSONL SKB" onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])} />
        </div>
        {preview && (
          <div className="mt-3">
            <p className="tnum text-sm">
              Total {preview.counts.total} · diterima {preview.counts.accepted} · ditolak {preview.counts.rejected} · duplikat {preview.counts.duplicates} ·
              konflik {preview.counts.conflicts} · lisensi belum jelas {preview.counts.licenseUnclear} · berlaku s.d. {new Date(preview.expiresAt).toLocaleString("id-ID")}
            </p>
            <ul className="mt-2 flex flex-col gap-1 text-sm">
              {preview.rows.map((r) => (
                <li key={r.index}>
                  <code>{r.id ?? `baris ${r.index + 1}`}</code> — <strong>{r.status}</strong>
                  {r.issues.length > 0 && <span style={{ color: "var(--muted)" }}> — {r.issues.join(" ")}</span>}
                </li>
              ))}
            </ul>
            <button className="btn btn-primary mt-2" onClick={commit} disabled={preview.counts.accepted === 0}>
              Commit {preview.counts.accepted} soal diterima
            </button>
          </div>
        )}
      </section>

      <section className="mt-4" aria-label="Antrean review SKB">
        <div className="flex flex-wrap items-end gap-2">
          <div>
            <label className="text-sm font-semibold" htmlFor="status">Status</label>
            <select id="status" className="input mt-1 w-auto" value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="needs_review">Perlu ditinjau</option>
              <option value="draft">Draft</option>
              <option value="quarantined">Karantina</option>
              <option value="approved">Disetujui</option>
              <option value="rejected">Ditolak</option>
            </select>
          </div>
          <div className="flex-1">
            <label className="text-sm font-semibold" htmlFor="reason">Alasan keputusan (tercatat di riwayat review)</label>
            <input id="reason" className="input mt-1" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="mis. Kunci terverifikasi pada UU 20/2023 Pasal 3" />
          </div>
        </div>
        <ul className="mt-3 flex flex-col gap-2">
          {rows.map((q) => (
            <li key={q.id} className="card p-3">
              <p className="text-xs" style={{ color: "var(--muted)" }}>{q.id} · {q.topicLabel} · split {q.split} · asal {q.origin} · kesulitan {q.difficulty}</p>
              <p className="mt-1 line-clamp-3 text-sm">{q.stem}</p>
              <div className="mt-2 flex gap-2">
                <button className="btn btn-primary text-sm" onClick={() => review(q.id, "approved")}>Setujui</button>
                <button className="btn btn-ghost text-sm" onClick={() => review(q.id, "quarantined")}>Karantina</button>
                <button className="btn btn-ghost text-sm" onClick={() => review(q.id, "rejected")}>Tolak</button>
              </div>
            </li>
          ))}
          {rows.length === 0 && <p className="text-sm" style={{ color: "var(--muted)" }}>Tidak ada soal pada status ini.</p>}
        </ul>
      </section>
    </div>
  );
}
