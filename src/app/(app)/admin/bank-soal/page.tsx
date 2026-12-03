"use client";
import { useEffect, useState } from "react";
import { api, ApiError } from "@/lib/api-client";

interface QRow { id: string; status: string; section: string; topic_id: string; stem: string; review_method: string; split?: string }
interface Quality { byStatus: { status: string; n: number }[]; byTopic: { topic_id: string; split: string; n: number }[]; bySection: { section: string; split: string; n: number }[]; families: number; holdoutLeakage: number }

export default function AdminBankPage() {
  const [status, setStatus] = useState("needs_review");
  const [rows, setRows] = useState<QRow[]>([]);
  const [quality, setQuality] = useState<Quality | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<{ runId: string; total: number; valid: number; invalid: number; duplicates: number } | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  async function load() {
    try {
      const r = await api<{ questions: QRow[] }>(`/admin/questions?status=${status}`);
      setRows(r.questions);
      setQuality(await api<Quality>("/admin/bank-quality"));
    } catch (e) { setError(e instanceof ApiError ? e.message : "Gagal memuat"); }
  }
  // eslint-disable-next-line react-hooks/exhaustive-deps -- load membaca status terbaru
  useEffect(() => { load(); }, [status]);

  async function review(id: string, verdict: string) {
    try {
      await api(`/admin/questions/${id}/review`, { method: "PATCH", body: JSON.stringify({ verdict, reviewMethod: "human", evidence: "Ditinjau dari panel admin" }) });
      setMsg(`Soal ${id}: ${verdict}`);
      load();
    } catch (e) { setMsg(e instanceof ApiError ? e.message : "Gagal"); }
  }

  async function onFile(file: File) {
    const text = await file.text();
    try {
      const r = await api<{ runId: string; total: number; valid: number; invalid: number; duplicates: number }>("/admin/imports/preview", { method: "POST", body: text });
      setPreview(r);
    } catch (e) { setMsg(e instanceof ApiError ? e.message : "Preview gagal"); }
  }

  async function commit() {
    if (!preview) return;
    try {
      const r = await api<{ inserted: number; skippedExisting: number }>(`/admin/imports/${preview.runId}/commit`, { method: "POST", body: "{}" });
      setMsg(`Impor selesai: ${r.inserted} soal masuk sebagai draft, ${r.skippedExisting} dilewati (sudah ada).`);
      setPreview(null);
      load();
    } catch (e) { setMsg(e instanceof ApiError ? e.message : "Commit gagal"); }
  }

  return (
    <div>
      <h1 className="text-2xl font-extrabold">Bank Soal (Admin)</h1>
      <p className="mt-1 text-sm" style={{ color: "var(--muted)" }}>
        Panel ini untuk bank SKD. Bank SKB (registry sumber, impor, review) ada di{" "}
        <a className="underline" href="/admin/skb/bank-soal">Bank Soal SKB (Admin)</a>.
      </p>
      {error && <p role="alert" className="mt-2 text-sm" style={{ color: "var(--danger)" }}>{error}</p>}
      {msg && <p className="mt-2 text-sm" role="status" style={{ color: "var(--forest)" }}>{msg}</p>}
      {quality && (
        <section className="card mt-4 p-4" aria-label="Kualitas bank">
          <p className="text-sm">
            Status: {quality.byStatus.map((s) => `${s.status} ${s.n}`).join(" · ") || "kosong"} · Famili {quality.families} · Kebocoran holdout terdeteksi: {quality.holdoutLeakage}
          </p>
          <p className="tnum mt-1 text-sm" style={{ color: "var(--muted)" }}>
            Approved per seksi/split: {quality.bySection.map((s) => `${s.section}/${s.split} ${s.n}`).join(" · ") || "belum ada"}
          </p>
        </section>
      )}

      <section className="card mt-4 p-4" aria-label="Impor JSONL">
        <h2 className="font-bold">Impor question.v1 (JSONL, maks 10MB)</h2>
        <p className="text-sm" style={{ color: "var(--muted)" }}>Selalu preview dulu. Soal valid masuk sebagai draft/needs_review — tidak ada approval massal.</p>
        <input type="file" accept=".jsonl,.json" className="mt-2" aria-label="Pilih berkas JSONL" onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])} />
        {preview && (
          <div className="mt-3">
            <p className="tnum text-sm">Total {preview.total} · valid {preview.valid} · tidak valid {preview.invalid} · duplikat {preview.duplicates}</p>
            <button className="btn btn-primary mt-2" onClick={commit}>Commit {preview.valid} soal valid</button>
          </div>
        )}
      </section>

      <section className="mt-4" aria-label="Antrean review">
        <label className="text-sm font-semibold" htmlFor="status">Status</label>
        <select id="status" className="input mt-1 w-auto" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="needs_review">Perlu ditinjau</option>
          <option value="draft">Draft</option>
          <option value="quarantined">Karantina</option>
          <option value="approved">Disetujui</option>
          <option value="rejected">Ditolak</option>
        </select>
        <ul className="mt-3 flex flex-col gap-2">
          {rows.map((q) => (
            <li key={q.id} className="card p-3">
              <p className="text-xs" style={{ color: "var(--muted)" }}>{q.id} · {q.section} · {q.topic_id} · review: {q.review_method}</p>
              <p className="mt-1 line-clamp-3 text-sm">{q.stem}</p>
              <div className="mt-2 flex gap-2">
                <button className="btn btn-primary text-sm" onClick={() => review(q.id, "approve")}>Setujui</button>
                <button className="btn btn-ghost text-sm" onClick={() => review(q.id, "quarantine")}>Karantina</button>
                <button className="btn btn-ghost text-sm" onClick={() => review(q.id, "reject")}>Tolak</button>
              </div>
            </li>
          ))}
          {rows.length === 0 && <p className="text-sm" style={{ color: "var(--muted)" }}>Tidak ada soal pada status ini.</p>}
        </ul>
      </section>
    </div>
  );
}
