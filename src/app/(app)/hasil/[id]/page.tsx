"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { api, ApiError } from "@/lib/api-client";

interface ResultData {
  result: { bySection: Record<string, number>; total: number; answered: number; blank: number; byTopic: Record<string, { earned: number; max: number; n: number }> };
  threshold: { status: string; label: string };
  nonstandard: boolean; freshness: string; mode: string; qualityFlag: string | null;
  items: { position: number; question_id: string; selected_option_id: string | null; earned_points: number | null; topic_id: string; section: string }[];
}
const MAX: Record<string, number> = { TWK: 150, TIU: 175, TKP: 225 };
const TH: Record<string, number> = { TWK: 65, TIU: 80, TKP: 166 };

export default function ResultPage({ params }: { params: Promise<{ id: string }> }) {
  const [id, setId] = useState<string>("");
  const [data, setData] = useState<ResultData | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => { params.then((p) => setId(p.id)); }, [params]);
  useEffect(() => {
    if (!id) return;
    api<ResultData>(`/attempts/${id}/result`).then(setData).catch((e) => setError(e instanceof ApiError ? e.message : "Hasil belum tersedia"));
  }, [id]);

  if (error) return <p role="alert" style={{ color: "var(--danger)" }}>{error}</p>;
  if (!data) return <p>Menghitung hasil…</p>;
  const wrong = data.items.filter((i) => (i.earned_points ?? 0) < 5);

  return (
    <div>
      <h1 className="text-2xl font-extrabold">Hasil {data.mode === "cat" ? "CAT" : data.mode === "diagnostic" ? "diagnostik" : "latihan"}</h1>
      <div className="mt-1 flex flex-wrap gap-2">
        <span className="chip">{data.freshness === "fresh" ? "Sesi segar" : data.freshness === "repeat" ? "Pengulangan" : "Nonstandar"}</span>
        {data.nonstandard && <span className="chip">Komposisi nonstandar</span>}
        <span className="chip">Terjawab {data.result.answered} · kosong {data.result.blank}</span>
      </div>
      <section className="card mt-4 p-5" aria-label="Skor total">
        <p className="text-sm" style={{ color: "var(--muted)" }}>Total skor latihan</p>
        <p className="tnum text-4xl font-extrabold">{data.result.total}<span className="text-lg font-semibold" style={{ color: "var(--muted)" }}>/550</span></p>
        <p className="mt-1 font-semibold" style={{ color: data.threshold.status === "meets" ? "var(--forest)" : "var(--amber)" }}>{data.threshold.label}</p>
        <p className="text-xs" style={{ color: "var(--muted)" }}>Label ini menilai ambang batas latihan saja. Kelulusan nyata ditentukan peringkat, kebutuhan formasi, dan tahap berikutnya.</p>
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          {(["TWK", "TIU", "TKP"] as const).map((s) => {
            const v = data.result.bySection[s];
            const pct = Math.min(100, (v / MAX[s]) * 100);
            return (
              <div key={s}>
                <p className="tnum text-sm font-semibold">{s}: {v}/{MAX[s]} <span style={{ color: "var(--muted)" }}>(ambang {TH[s]})</span></p>
                <div className="mt-1 h-2 rounded bg-[#E7EBE7]" role="img" aria-label={`${s} ${v} dari ${MAX[s]}`}>
                  <div className="h-2 rounded" style={{ width: `${pct}%`, background: v >= TH[s] ? "var(--forest)" : "var(--amber)" }} />
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <section className="mt-5" aria-label="Per topik">
        <h2 className="text-lg font-bold">Per topik</h2>
        <ul className="mt-2 grid gap-2 sm:grid-cols-2">
          {Object.entries(data.result.byTopic).map(([topic, t]) => (
            <li key={topic} className="card flex items-center justify-between p-3">
              <span className="text-sm">{topic}</span>
              <span className="tnum text-sm font-semibold">{t.earned}/{t.max} · {t.n} soal</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="mt-5" aria-label="Tinjau jawaban">
        <h2 className="text-lg font-bold">Tinjau jawaban ({wrong.length} belum penuh)</h2>
        <ul className="mt-2 flex flex-col gap-2">
          {wrong.slice(0, 30).map((i) => (
            <li key={i.position} className="card flex items-center justify-between p-3">
              <span className="text-sm">Soal {i.position + 1} · {i.section} · {i.topic_id}</span>
              <span className="tnum text-sm">{i.earned_points ?? 0}/5</span>
            </li>
          ))}
        </ul>
        <div className="mt-4 flex flex-wrap gap-2">
          <Link className="btn btn-primary" href={`/latihan/${id}`}>Buka pembahasan per soal</Link>
          <Link className="btn btn-ghost" href="/review">Ke pengulangan terjadwal</Link>
          <Link className="btn btn-ghost" href="/">Kembali ke Hari Ini</Link>
        </div>
      </section>
    </div>
  );
}
