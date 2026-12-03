"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { api, ApiError, requestId } from "@/lib/api-client";

interface Lesson {
  slug: string; title: string; trackRevisionId: string; topicId: string; topicLabel: string;
  coverageLabel: string; goal: string; competency: string; explanation: string; example: string;
  mistakes: string; summary: string; sourceRefs: { id: string; locator: string }[]; learningFamilies: number;
}

export default function SkbLessonPage() {
  const params = useParams<{ slug: string }>();
  const router = useRouter();
  const [lesson, setLesson] = useState<Lesson | null>(null);
  const [missing, setMissing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api<Lesson>(`/skb/lessons/${params.slug}`)
      .then(setLesson)
      .catch((e) => {
        if (e instanceof ApiError && e.status === 404) setMissing(true);
        else setError("Materi gagal dimuat.");
      });
  }, [params.slug]);

  async function startPractice() {
    if (!lesson) return;
    setBusy(true);
    try {
      const count = Math.min(10, lesson.learningFamilies);
      const res = await api<{ attemptId: string }>("/skb/attempts", {
        method: "POST",
        body: JSON.stringify({ mode: "practice", trackRevisionId: lesson.trackRevisionId, topicId: lesson.topicId, count, requestId: requestId() }),
      });
      router.push(`/skb/latihan/${res.attemptId}`);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Gagal memulai latihan");
      setBusy(false);
    }
  }

  if (missing) {
    return (
      <div>
        <p className="page-eyebrow">SKB · Materi</p>
        <h1 className="page-title">Materi belum tersedia</h1>
        <p className="page-subtitle">
          Materi untuk topik ini belum tersedia atau sumbernya masih perlu review. Kembali ke eksplorasi SKB untuk
          memilih topik lain yang materinya sudah terbit.
        </p>
        <Link href="/skb" className="btn btn-primary mt-4 inline-flex">Kembali ke SKB</Link>
      </div>
    );
  }
  if (!lesson && !error) return <p className="text-sm muted">Memuat materi…</p>;
  if (!lesson) return <p role="alert" className="text-sm font-semibold text-[var(--danger)]">{error}</p>;

  const section = (title: string, body: string) => (
    <section className="card mt-4 p-5">
      <h2 className="font-bold">{title}</h2>
      <p className="mt-2 text-sm leading-relaxed">{body}</p>
    </section>
  );

  return (
    <div>
      <header className="mb-2">
        <p className="page-eyebrow">SKB · {lesson.topicLabel} · {lesson.coverageLabel}</p>
        <h1 className="page-title">{lesson.title}</h1>
      </header>
      {error && <p role="alert" className="card mb-4 px-4 py-3 text-sm font-semibold text-[var(--danger)]">{error}</p>}
      {section("Tujuan", lesson.goal)}
      {section("Kompetensi utama", lesson.competency)}
      {section("Penjelasan", lesson.explanation)}
      {section("Contoh", lesson.example)}
      {section("Kesalahan umum", lesson.mistakes)}
      {section("Rangkuman", lesson.summary)}
      <section className="card mt-4 p-5">
        <h2 className="font-bold">Sumber</h2>
        <ul className="mt-2 text-sm">
          {lesson.sourceRefs.map((s) => (
            <li key={s.id}>{s.id} — {s.locator}</li>
          ))}
        </ul>
        <div className="mt-4">
          {lesson.learningFamilies > 0 ? (
            <button type="button" className="btn btn-primary" onClick={startPractice} disabled={busy}>
              Lanjut latihan ({Math.min(10, lesson.learningFamilies)} soal)
            </button>
          ) : (
            <p role="status" className="text-sm">
              Stok soal latihan topik ini 0 — materi tetap bisa dibaca; pilih topik lain untuk berlatih.
            </p>
          )}
        </div>
      </section>
      <p className="mt-4 text-sm"><Link href="/skb" className="font-semibold text-[var(--forest)] underline">Kembali ke SKB</Link></p>
    </div>
  );
}
