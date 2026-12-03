"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api-client";

interface TopicProgress {
  topicId: string; label: string; coverageLabel: string; learningFamilies: number;
  familiesSeen: number; sampleItems: number; sampleCorrect: number; latestPercent: number | null; measured: boolean;
}
interface TrackProgress {
  trackRevisionId: string; profileLabel: string; verificationStatus: string;
  attempts: number; finalizedAttempts: number; topics: TopicProgress[];
}
interface Progress { tracks: TrackProgress[] }

export default function SkbProgressPage() {
  const [data, setData] = useState<Progress | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api<Progress>("/skb/progress").then(setData).catch(() => setError("Progres gagal dimuat."));
  }, []);

  if (!data && !error) return <p className="text-sm muted">Memuat progres…</p>;
  if (error) return <p role="alert" className="text-sm font-semibold text-[var(--danger)]">{error}</p>;

  return (
    <div>
      <header className="mb-6">
        <p className="page-eyebrow">SKB</p>
        <h1 className="page-title">Progres SKB</h1>
        <p className="page-subtitle">Per target dan per topik. Percobaan ulang dipisahkan dari hitungan famili unik yang sudah kamu lihat.</p>
      </header>

      {data && data.tracks.length === 0 && (
        <section className="card p-5">
          <h2 className="font-bold">Belum diukur</h2>
          <p className="mt-2 text-sm">Belum ada target atau sesi SKB. Pilih target dulu untuk mulai mengukur progres.</p>
          <Link href="/skb/target" className="btn btn-primary mt-4 inline-flex">Pilih target</Link>
        </section>
      )}

      {data?.tracks.map((track) => (
        <section key={track.trackRevisionId} className="card mt-4 p-5" aria-label={track.profileLabel}>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="flex-1 font-bold">{track.profileLabel}</h2>
            <span className="chip tnum">{track.finalizedAttempts} sesi selesai</span>
          </div>
          <ul className="mt-3 flex flex-col gap-3">
            {track.topics.map((t) => (
              <li key={t.topicId} className="flex flex-col gap-1 text-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="flex-1 font-semibold">{t.label}</span>
                  <span className="chip">{t.coverageLabel}</span>
                </div>
                {t.measured ? (
                  <p className="muted">
                    Benar {t.sampleCorrect} dari {t.sampleItems} soal pada sesi selesai
                    ({t.sampleItems ? Math.round((t.sampleCorrect / t.sampleItems) * 10000) / 100 : 0}%) ·
                    famili unik terlihat {t.familiesSeen} dari {t.learningFamilies} famili latihan.
                    {t.sampleItems < 10 ? " Sampel kecil — angka belum stabil." : ""}
                  </p>
                ) : (
                  <p className="muted">Belum diukur — belum ada sesi selesai pada topik ini. Famili unik terlihat {t.familiesSeen}.</p>
                )}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
