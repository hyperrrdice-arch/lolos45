"use client";
import { Suspense, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { api, ApiError } from "@/lib/api-client";

interface Msg { role: "user" | "assistant"; content: string; source?: string; citations?: { sourceId: string; locator: string }[] }
interface Usage { enabled: boolean; model: string | null; providerHost: string | null; usage: { requests: number; tokens: number }; limits: { dailyRequests: number; dailyTokens: number } }

const MODES = [
  { id: "concept", label: "Jelaskan konsep" },
  { id: "explain", label: "Bedah soal ini" },
  { id: "hint", label: "Petunjuk saja" },
  { id: "quick_method", label: "Cara cepat" },
  { id: "compare_options", label: "Bandingkan opsi" },
  { id: "daily_coach", label: "Saran belajar hari ini" },
] as const;

function TutorInner() {
  const params = useSearchParams();
  const questionId = params.get("questionId");
  const topicId = params.get("topicId");
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [mode, setMode] = useState<string>(questionId ? "explain" : "concept");
  const [usage, setUsage] = useState<Usage | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const threadRef = useRef<string | null>(null);

  useEffect(() => { api<Usage>("/tutor").then(setUsage).catch(() => undefined); }, []);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (!input.trim() || busy) return;
    const text = input.trim();
    setMessages((m) => [...m, { role: "user", content: text }]);
    setInput("");
    setBusy(true);
    setError(null);
    try {
      const res = await api<{ threadId: string; answer: string; source: string; citations: { sourceId: string; locator: string }[]; insufficientEvidence: boolean; message?: string }>(`/tutor`, {
        method: "POST",
        body: JSON.stringify({ threadId: threadRef.current, topicId, questionId, mode, message: text }),
      });
      threadRef.current = res.threadId;
      setMessages((m) => [...m, { role: "assistant", content: `${res.message ? res.message + "\n\n" : ""}${res.answer}`, source: res.source, citations: res.citations }]);
      api<Usage>("/tutor").then(setUsage).catch(() => undefined);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Tutor tidak dapat menjawab saat ini");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <h1 className="text-2xl font-extrabold">Tutor</h1>
      <p className="text-sm" style={{ color: "var(--muted)" }}>
        {usage?.enabled
          ? `Model AI aktif (${usage.model} via ${usage.providerHost}). Pemakaian hari ini: ${usage.usage.requests}/${usage.limits.dailyRequests} permintaan.`
          : "Tutor AI tidak aktif di server ini. Kamu tetap mendapat pembahasan terverifikasi dan materi terkait — semua fitur belajar inti berjalan tanpa AI."}
      </p>
      {questionId && <p className="chip mt-2">Konteks: soal {questionId}</p>}
      {topicId && <p className="chip mt-2 ml-2">Topik: {topicId}</p>}

      <div className="mt-4 flex flex-col gap-3" aria-live="polite">
        {messages.map((m, i) => (
          <div key={i} className={`card p-4 ${m.role === "user" ? "ml-8" : "mr-2"}`}>
            <p className="text-xs font-bold" style={{ color: m.role === "user" ? "var(--ink)" : "var(--forest)" }}>
              {m.role === "user" ? "Kamu" : m.source === "ai" ? "Tutor AI" : "Pembahasan terverifikasi"}
            </p>
            <p className="mt-1 whitespace-pre-line text-sm leading-relaxed">{m.content}</p>
            {m.citations && m.citations.length > 0 && (
              <p className="mt-2 text-xs" style={{ color: "var(--muted)" }}>Sumber: {m.citations.map((c) => `${c.sourceId} (${c.locator})`).join("; ")}</p>
            )}
          </div>
        ))}
        {messages.length === 0 && (
          <p className="text-sm" style={{ color: "var(--muted)" }}>Contoh: &ldquo;Jelaskan beda premis universal dan partikular&rdquo;, atau buka tutor dari pembahasan soal untuk mode bedah soal.</p>
        )}
      </div>
      {error && <p role="alert" className="mt-3 text-sm" style={{ color: "var(--danger)" }}>{error}</p>}
      <form onSubmit={send} className="card mt-4 p-3">
        <label className="text-sm font-semibold" htmlFor="mode">Mode</label>
        <select id="mode" className="input mt-1" value={mode} onChange={(e) => setMode(e.target.value)}>
          {MODES.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
        </select>
        <label className="sr-only" htmlFor="msg">Pertanyaan</label>
        <textarea id="msg" className="input mt-2" rows={3} maxLength={4000} value={input} onChange={(e) => setInput(e.target.value)} placeholder="Tulis pertanyaanmu…" />
        <button className="btn btn-primary mt-2 w-full justify-center" disabled={busy}>{busy ? "Menjawab…" : "Kirim"}</button>
      </form>
    </div>
  );
}

export default function TutorPage() {
  return <Suspense fallback={<p>Memuat tutor…</p>}><TutorInner /></Suspense>;
}
