"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { api, ApiError } from "@/lib/api-client";
import { TOPIC_BY_ID } from "@/domain/exam/taxonomy";
import { Icon } from "@/components/Icon";

interface ResultData {
  result: {
    bySection: Record<string, number>;
    total: number;
    answered: number;
    blank: number;
    byTopic: Record<string, { earned: number; max: number; n: number }>;
  };
  threshold: { status: string; label: string } | null;
  thresholdApplicable?: boolean;
  standardComposition?: boolean;
  maxTotal?: number;
  maxBySection?: Record<string, number>;
  nonstandard: boolean;
  freshness: string;
  mode: string;
  qualityFlag: string | null;
  items: { position: number; earned_points: number | null; topic_id: string; section: string }[];
}

const SECTION_COUNTS = { TWK: 30, TIU: 35, TKP: 45 } as const;
const SECTIONS = ["TWK", "TIU", "TKP"] as const;

export default function ResultPage({ params }: { params: Promise<{ id: string }> }) {
  const [id, setId] = useState("");
  const [data, setData] = useState<ResultData | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => { params.then(({ id }) => setId(id)); }, [params]);
  useEffect(() => {
    if (!id) return;
    api<ResultData>("/attempts/" + id + "/result")
      .then(setData)
      .catch((err) => setError(err instanceof ApiError ? err.message : "Hasil belum tersedia"));
  }, [id]);

  if (error) return <p role="alert" className="card p-5 text-[var(--danger)]">{error}</p>;
  if (!data) return <p role="status" className="muted">Menghitung hasil…</p>;

  const sections = SECTIONS.map((section) => ({
    section,
    count: data.items.filter((item) => item.section === section).length,
    score: data.result.bySection[section] ?? 0,
  }));
  const fullFormat = data.thresholdApplicable ?? ((data.mode === "cat" || data.mode === "diagnostic")
    && !data.nonstandard && sections.every(({ section, count }) => count === SECTION_COUNTS[section]));
  const examMode = data.mode === "cat" || data.mode === "diagnostic";
  const corrections = data.items.filter((item) => (item.earned_points ?? 0) < 5);
  const title = data.mode === "cat" ? "Hasil CAT" : data.mode === "diagnostic" ? "Hasil diagnostik"
    : data.mode === "review" ? "Hasil pengulangan" : "Hasil latihan";

  return (
    <div>
      <header className="mb-6">
        <h1 className="page-title">{title}</h1>
        <p className="page-subtitle mt-2">{data.result.answered} terjawab · {data.result.blank} kosong</p>
      </header>

      <section className="dashboard-hero" aria-label="Skor total">
        <div className="dashboard-hero-art" aria-hidden="true" />
        <div className="dashboard-hero-copy">
          <p className="text-sm font-semibold text-[#c5ded6]">Total skor latihan</p>
          <p className="tnum mt-1 text-5xl leading-tight font-bold sm:text-6xl">
            {data.result.total}<span className="ml-2 text-xl font-medium text-[#c5ded6]">/ {data.items.length * 5}</span>
          </p>
          {fullFormat && data.threshold && <p className="mt-2 font-semibold">{data.threshold.label}</p>}
          {examMode && !fullFormat && <p className="mt-2 text-sm text-[#c5ded6]">Nonstandar — ambang resmi tidak berlaku untuk komposisi sesi ini.</p>}
          {data.qualityFlag === "defective_revision" && <p className="mt-2 text-sm text-[#c5ded6]">Sesi ini memakai revisi soal yang kemudian dikoreksi. Skor asal dipertahankan; sesi dikeluarkan dari metrik kesiapan.</p>}
          {data.qualityFlag && data.qualityFlag !== "defective_revision" && <p className="mt-2 text-sm text-[#c5ded6]">Sesi ini memiliki catatan kualitas.</p>}
          {data.freshness === "repeat" && <p className="mt-2 text-sm text-[#c5ded6]">Mode pengulangan</p>}
          {data.nonstandard && <p className="mt-2 text-sm text-[#c5ded6]">Komposisi nonstandar</p>}
        </div>
      </section>

      <dl className="mt-4 grid gap-3 sm:grid-cols-3" aria-label="Skor per seksi">
        {sections.filter(({ count }) => count > 0).map(({ section, count, score }) => (
          <div key={section} className="card p-4">
            <dt className="muted text-sm font-semibold">{section}</dt>
            <dd className="tnum mt-1 text-xl font-bold">{score} <span className="muted text-sm font-medium">/ {count * 5}</span></dd>
            <dd className="mt-2">
              <progress className="block h-2 w-full accent-[var(--forest)]" aria-label={"Skor " + section} max={count * 5} value={score} />
            </dd>
          </div>
        ))}
      </dl>

      <div className="mt-5 grid items-start gap-4 lg:grid-cols-2">
        <section className="card min-w-0 p-5" aria-labelledby="result-topic">
          <h2 id="result-topic" className="flex items-center gap-2 text-lg font-bold"><Icon name="chart" /> Skor per topik</h2>
          <ul className="mt-3 divide-y divide-[var(--border)]">
            {Object.entries(data.result.byTopic).map(([topic, summary]) => (
              <li key={topic} className="flex flex-wrap justify-between gap-2 py-3 text-sm">
                <span>{TOPIC_BY_ID.get(topic)?.label ?? topic}</span>
                <span className="tnum font-semibold">{summary.earned} / {summary.max} · {summary.n} soal</span>
              </li>
            ))}
          </ul>
        </section>
        <section className="card min-w-0 p-5" aria-labelledby="result-review">
          <h2 id="result-review" className="flex items-center gap-2 text-lg font-bold"><Icon name="book" /> Tinjau jawaban</h2>
          <p className="muted mt-1 text-sm">{corrections.length ? corrections.length + " soal dengan skor di bawah maksimum." : "Semua soal mendapat skor penuh."}</p>
          <ul className="mt-3 divide-y divide-[var(--border)]">
            {corrections.slice(0, 30).map((item) => (
              <li key={item.position} className="py-3 text-sm">
                <Link className="flex flex-wrap justify-between gap-2 hover:underline" href={"/latihan/" + id + "?soal=" + (item.position + 1)}>
                  <span>Soal {item.position + 1} · {TOPIC_BY_ID.get(item.topic_id)?.label ?? item.section}</span>
                  <span className="tnum font-semibold">{item.earned_points ?? 0} / 5</span>
                </Link>
              </li>
            ))}
          </ul>
          <div className="mt-4 flex flex-wrap gap-2">
            <Link className="btn btn-primary" href={"/latihan/" + id}>Buka pembahasan per soal</Link>
            <Link className="btn btn-ghost" href="/review">Ke pengulangan</Link>
          </div>
        </section>
      </div>

      <Link className="btn btn-ghost mt-5" href="/">Kembali ke Hari Ini</Link>
    </div>
  );
}
