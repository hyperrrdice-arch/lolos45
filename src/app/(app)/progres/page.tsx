"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/api-client";

interface TopicStat {
  topicId: string; section: string; label: string;
  mastery: { m: number | null; n: number; confidence: number; label: string };
  overdueCount: number; lastTested: string | null; priority: number;
}
interface Progress {
  topics: TopicStat[];
  catHistory: { id: string; mode: string; freshness: string; started_at: string; score: { total: number; bySection: Record<string, number> } }[];
  readiness: { status: string; sample: number; medianTotal: number | null; label: string };
  coverage: { topicsPracticed: number; topicsTotal: number; pool: Record<string, number> };
}

export default function ProgressPage() {
  const [data, setData] = useState<Progress | null>(null);
  useEffect(() => { api<Progress>("/progress").then(setData).catch(() => undefined); }, []);
  if (!data) return <p>Memuat progres…</p>;
  const poolTotal = Object.values(data.coverage.pool).reduce((s, n) => s + n, 0);

  return (
    <div>
      <h1 className="text-2xl font-extrabold">Progres</h1>
      <section className="card mt-4 p-4" aria-label="Kesiapan">
        <h2 className="font-bold">Kesiapan (bukti latihan)</h2>
        <p className="mt-1 text-sm">{data.readiness.label}{data.readiness.medianTotal != null ? ` — median total ${data.readiness.medianTotal}/550` : ""}</p>
        <p className="text-xs" style={{ color: "var(--muted)" }}>
          Hanya CAT segar independen yang dihitung. Cakupan: {data.coverage.topicsPracticed}/{data.coverage.topicsTotal} topik pernah dilatih · bank terverifikasi {poolTotal} soal. Ini bukti latihan, bukan probabilitas kelulusan.
        </p>
      </section>

      <section className="mt-5" aria-label="Riwayat CAT">
        <h2 className="text-lg font-bold">Riwayat CAT & diagnostik</h2>
        {data.catHistory.length === 0 ? (
          <p className="mt-2 text-sm" style={{ color: "var(--muted)" }}>Belum ada simulasi yang diselesaikan.</p>
        ) : (
          <ul className="mt-2 flex flex-col gap-2">
            {[...data.catHistory].reverse().map((c) => (
              <li key={c.id} className="card flex flex-wrap items-center gap-2 p-3 text-sm">
                <span className="font-semibold">{c.mode === "cat" ? "CAT" : "Diagnostik"}</span>
                <span className="chip">{c.freshness}</span>
                <span className="tnum">Total {c.score.total} · TWK {c.score.bySection.TWK} · TIU {c.score.bySection.TIU} · TKP {c.score.bySection.TKP}</span>
                <span style={{ color: "var(--muted)" }}>{c.started_at.slice(0, 10)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="mt-5" aria-label="Penguasaan per topik">
        <h2 className="text-lg font-bold">Penguasaan per topik</h2>
        <p className="text-xs" style={{ color: "var(--muted)" }}>Estimasi heuristik dari pertemuan pertama per soal (maks 30 terakhir), bukan probabilitas terkalibrasi.</p>
        {(["TWK", "TIU", "TKP"] as const).map((s) => (
          <div key={s} className="mt-3">
            <h3 className="font-bold">{s}</h3>
            <ul className="mt-1 flex flex-col gap-1.5">
              {data.topics.filter((t) => t.section === s).map((t) => (
                <li key={t.topicId} className="card flex items-center gap-3 p-3">
                  <span className="flex-1 text-sm">{t.label}</span>
                  <span className="tnum text-sm" style={{ color: "var(--muted)" }}>n={t.mastery.n}{t.overdueCount ? ` · ${t.overdueCount} tempo` : ""}</span>
                  <span className="w-28">
                    {t.mastery.m == null ? (
                      <span className="text-sm" style={{ color: "var(--muted)" }}>Belum diukur</span>
                    ) : (
                      <span className="block h-2 rounded bg-[#E7EBE7]"><span className="block h-2 rounded" style={{ width: `${Math.round(t.mastery.m * 100)}%`, background: "var(--forest)" }} /></span>
                    )}
                  </span>
                  <span className="tnum w-12 text-right text-sm font-semibold">{t.mastery.m == null ? "—" : `${Math.round(t.mastery.m * 100)}%`}</span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </section>
    </div>
  );
}
