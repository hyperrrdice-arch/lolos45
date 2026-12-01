"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { api, ApiError } from "@/lib/api-client";
import { TOPICS } from "@/domain/exam/taxonomy";

interface TopicRow { id: string; section: string; label: string; approvedCount: number; mastery: { m: number | null; label: string } | null; overdueCount: number }

export default function PracticeHome() {
  const [topics, setTopics] = useState<TopicRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [starting, setStarting] = useState<string | null>(null);

  useEffect(() => {
    api<{ topics: TopicRow[] }>("/topics").then((r) => setTopics(r.topics)).catch((e) => setError(e.message));
  }, []);

  async function start(topicId: string) {
    setStarting(topicId);
    try {
      const res = await api<{ attemptId: string }>("/attempts", { method: "POST", body: JSON.stringify({ mode: "practice", topicId, count: 10 }) });
      window.location.href = `/latihan/${res.attemptId}`;
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Gagal memulai latihan");
      setStarting(null);
    }
  }

  return (
    <div>
      <h1 className="text-2xl font-extrabold">Latihan</h1>
      <p className="text-sm" style={{ color: "var(--muted)" }}>Hasil hanya tampil setelah kamu menekan &ldquo;Periksa jawaban&rdquo;. Soal dari bank terverifikasi (split belajar).</p>
      {error && <p role="alert" className="mt-3 text-sm" style={{ color: "var(--danger)" }}>{error}</p>}
      {(["TWK", "TIU", "TKP"] as const).map((section) => (
        <section key={section} className="mt-5" aria-label={`Latihan ${section}`}>
          <h2 className="text-lg font-bold">{section}</h2>
          <ul className="mt-2 grid gap-2 sm:grid-cols-2">
            {topics.filter((t) => t.section === section).map((t) => (
              <li key={t.id} className="card p-3">
                <p className="font-semibold">{t.label}</p>
                <p className="text-xs" style={{ color: "var(--muted)" }}>
                  {t.approvedCount} soal terverifikasi · penguasaan: {t.mastery?.label ?? "Belum diukur"}{t.mastery?.m != null ? ` ${Math.round(t.mastery.m * 100)}%` : ""}{t.overdueCount ? ` · ${t.overdueCount} jatuh tempo` : ""}
                </p>
                <div className="mt-2 flex gap-2">
                  <button className="btn btn-primary text-sm" disabled={t.approvedCount === 0 || starting === t.id} onClick={() => start(t.id)}>
                    {t.approvedCount === 0 ? "Soal belum tersedia" : starting === t.id ? "Menyiapkan…" : "Latihan 10 soal"}
                  </button>
                  <Link className="btn btn-ghost text-sm" href={`/belajar/${t.id}`}>Materi</Link>
                </div>
              </li>
            ))}
          </ul>
        </section>
      ))}
      <p className="mt-4 text-xs" style={{ color: "var(--muted)" }}>Topik resmi mengikuti Lampiran I F KepmenPANRB 674/2026 ({TOPICS.length} topik).</p>
    </div>
  );
}
