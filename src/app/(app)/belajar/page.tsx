"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api-client";
import { TOPICS } from "@/domain/exam/taxonomy";

interface TopicRow { id: string; approvedCount: number }

export default function LearnHome() {
  const [counts, setCounts] = useState<Map<string, number>>(new Map());
  useEffect(() => {
    api<{ topics: TopicRow[] }>("/topics").then((r) => setCounts(new Map(r.topics.map((t) => [t.id, t.approvedCount])))).catch(() => undefined);
  }, []);
  return (
    <div>
      <h1 className="text-2xl font-extrabold">Belajar</h1>
      <p className="text-sm" style={{ color: "var(--muted)" }}>21 topik resmi Lampiran I F KepmenPANRB 674/2026. Setiap pelajaran mencantumkan sumbernya.</p>
      {(["TWK", "TIU", "TKP"] as const).map((s) => (
        <section key={s} className="mt-5" aria-label={`Materi ${s}`}>
          <h2 className="text-lg font-bold">{s}</h2>
          <ul className="mt-2 grid gap-2 sm:grid-cols-2">
            {TOPICS.filter((t) => t.section === s).map((t) => (
              <li key={t.id} className="card p-3">
                <Link href={`/belajar/${t.id}`} className="font-semibold hover:underline">{t.label}</Link>
                <p className="mt-1 line-clamp-2 text-xs" style={{ color: "var(--muted)" }}>{t.officialScope}</p>
                <p className="mt-1 text-xs">{counts.get(t.id) ?? 0} soal latihan terverifikasi</p>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
