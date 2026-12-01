"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { api, ApiError } from "@/lib/api-client";
import { TOPIC_BY_ID } from "@/domain/exam/taxonomy";

// Renderer markdown minimal & aman (teks lolos escape; hanya pola yang dikenal yang diubah).
function renderMarkdown(md: string): string {
  const esc = md.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const lines = esc.split("\n");
  const out: string[] = [];
  let inList = false;
  for (const line of lines) {
    if (/^## /.test(line)) { if (inList) { out.push("</ul>"); inList = false; } out.push(`<h2>${line.slice(3)}</h2>`); }
    else if (/^### /.test(line)) { if (inList) { out.push("</ul>"); inList = false; } out.push(`<h3>${line.slice(4)}</h3>`); }
    else if (/^- /.test(line)) { if (!inList) { out.push("<ul>"); inList = true; } out.push(`<li>${line.slice(2)}</li>`); }
    else if (line.trim() === "") { if (inList) { out.push("</ul>"); inList = false; } }
    else { if (inList) { out.push("</ul>"); inList = false; } out.push(`<p>${line}</p>`); }
  }
  if (inList) out.push("</ul>");
  return out.join("\n").replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>").replace(/`([^`]+)`/g, "<code>$1</code>");
}

export default function LessonPage({ params }: { params: Promise<{ topic: string }> }) {
  const router = useRouter();
  const [topicId, setTopicId] = useState("");
  const [lesson, setLesson] = useState<{ title: string; bodyMd: string; sourceRefs: { sourceId: string; locator: string }[]; reviewedAt: string | null } | null>(null);
  const [drillCount, setDrillCount] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => { params.then((p) => setTopicId(p.topic)); }, [params]);
  useEffect(() => {
    if (!topicId) return;
    api<{ lesson: typeof lesson; drillCount: number }>(`/lessons/${topicId}`)
      .then((r) => { setLesson(r.lesson); setDrillCount(r.drillCount); })
      .catch((e) => setError(e instanceof ApiError ? e.message : "Pelajaran belum tersedia"));
  }, [topicId]);

  const html = useMemo(() => (lesson ? renderMarkdown(lesson.bodyMd) : ""), [lesson]);
  const topic = TOPIC_BY_ID.get(topicId);

  async function startDrill() {
    setBusy(true);
    try {
      const res = await api<{ attemptId: string }>("/attempts", { method: "POST", body: JSON.stringify({ mode: "practice", topicId, count: 10 }) });
      router.push(`/latihan/${res.attemptId}`);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Belum ada soal untuk topik ini");
      setBusy(false);
    }
  }

  if (error) return <div><Link href="/belajar" className="text-sm font-semibold" style={{ color: "var(--forest)" }}>← Semua materi</Link><p role="alert" className="mt-3" style={{ color: "var(--danger)" }}>{error}</p></div>;
  if (!lesson) return <p>Memuat pelajaran…</p>;
  return (
    <article>
      <Link href="/belajar" className="text-sm font-semibold" style={{ color: "var(--forest)" }}>← Semua materi</Link>
      <h1 className="mt-2 text-2xl font-extrabold">{lesson.title}</h1>
      <p className="text-sm" style={{ color: "var(--muted)" }}>{topic?.section} · {topicId} · ditinjau {lesson.reviewedAt?.slice(0, 10) ?? "—"}</p>
      <div className="prose-lesson card mt-4 p-5" dangerouslySetInnerHTML={{ __html: html }} />
      <div className="card mt-4 p-4">
        <p className="text-sm font-semibold">Sumber</p>
        <ul className="mt-1 list-disc pl-5 text-sm" style={{ color: "var(--muted)" }}>
          {lesson.sourceRefs.map((s, i) => <li key={i}>{s.sourceId} — {s.locator}</li>)}
        </ul>
        <div className="mt-3 flex gap-2">
          <button className="btn btn-primary text-sm" onClick={startDrill} disabled={busy || drillCount === 0}>
            {drillCount === 0 ? "Latihan topik ini belum tersedia" : `Latihan ${Math.min(10, drillCount)} soal`}
          </button>
          <Link className="btn btn-ghost text-sm" href={`/tutor?topicId=${topicId}`}>Tanya tutor</Link>
        </div>
      </div>
    </article>
  );
}
