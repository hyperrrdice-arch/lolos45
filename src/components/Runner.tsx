"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { api, ApiError, requestId } from "@/lib/api-client";

interface Nav { position: number; answered: boolean; flagged: boolean; checked: boolean; section: string; topicId: string }
interface Meta {
  id: string; mode: string; freshness: string; status: string;
  startedAt: string; deadlineAt: string | null; serverNow: string;
  profile: { nonstandard?: boolean };
  navigator: Nav[];
}
interface Item {
  position: number; questionId: string; section: string; topicId: string; stem: string;
  options: { id: string; text: string }[];
  selectedOptionId: string | null; flagged: boolean; confidence: number | null; hintUsed: boolean;
  checked: boolean; responseRevision: number; status: string;
  correctOptionId?: string | null; optionScores?: Record<string, number> | null;
  explanation?: string; optionRationales?: Record<string, string>; earnedPoints?: number | null;
  sourceRefs?: { sourceId: string; locator: string }[];
}

function fmt(sec: number) {
  const s = Math.max(0, sec);
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}

export default function Runner({ attemptId }: { attemptId: string }) {
  const router = useRouter();
  const [meta, setMeta] = useState<Meta | null>(null);
  const [item, setItem] = useState<Item | null>(null);
  const [pos, setPos] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [remaining, setRemaining] = useState<number | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [reportMsg, setReportMsg] = useState<string | null>(null);
  const offsetRef = useRef(0);
  const isPractice = meta?.mode === "practice" || meta?.mode === "review";

  const loadMeta = useCallback(async () => {
    const m = await api<Meta>(`/attempts/${attemptId}`);
    offsetRef.current = new Date(m.serverNow).getTime() - Date.now();
    setMeta(m);
    return m;
  }, [attemptId]);

  const loadItem = useCallback(
    async (p: number) => {
      const it = await api<Item>(`/attempts/${attemptId}/items/${p}`);
      setItem(it);
      setPos(p);
    },
    [attemptId],
  );

  useEffect(() => {
    loadMeta()
      .then(() => loadItem(0))
      .catch((e) => setError(e instanceof ApiError ? e.message : "Gagal memuat sesi"));
  }, [attemptId, loadMeta, loadItem]);

  useEffect(() => {
    if (!meta?.deadlineAt) return;
    const t = setInterval(() => {
      const left = Math.floor((new Date(meta.deadlineAt!).getTime() - (Date.now() + offsetRef.current)) / 1000);
      setRemaining(left);
      if (left <= 0) {
        clearInterval(t);
        submit();
      }
    }, 500);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [meta?.deadlineAt]);

  async function save(optionId: string | null, extra?: { flagged?: boolean; confidence?: number | null }) {
    if (!item || meta?.status !== "active") return;
    try {
      const res = await api<{ revision: number }>(`/attempts/${attemptId}/items/${item.position}`, {
        method: "PUT",
        body: JSON.stringify({
          optionId,
          flagged: extra?.flagged ?? item.flagged,
          confidence: extra?.confidence !== undefined ? extra.confidence : item.confidence,
          expectedRevision: item.responseRevision,
          requestId: requestId(),
        }),
      });
      setItem({ ...item, selectedOptionId: optionId, responseRevision: res.revision, flagged: extra?.flagged ?? item.flagged, confidence: extra?.confidence !== undefined ? extra.confidence : item.confidence });
      setMeta((m) => (m ? { ...m, navigator: m.navigator.map((n) => (n.position === item.position ? { ...n, answered: !!optionId, flagged: extra?.flagged ?? n.flagged } : n)) } : m));
    } catch (e) {
      if (e instanceof ApiError && e.status === 409) {
        await loadItem(item.position);
        setError("Jawaban tersimpan dari sesi lain dimuat ulang.");
      } else if (e instanceof ApiError && e.status === 410) {
        router.replace(`/hasil/${attemptId}`);
      } else setError(e instanceof ApiError ? e.message : "Gagal menyimpan jawaban");
    }
  }

  async function check() {
    if (!item) return;
    try {
      const res = await api<{ item: Item }>(`/attempts/${attemptId}/items/${item.position}/check`, { method: "POST", body: "{}" });
      setItem(res.item);
      setMeta((m) => (m ? { ...m, navigator: m.navigator.map((n) => (n.position === item.position ? { ...n, checked: true } : n)) } : m));
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Gagal memeriksa jawaban");
    }
  }

  async function hint() {
    if (!item) return;
    try {
      await api(`/attempts/${attemptId}/items/${item.position}/hint`, { method: "POST", body: "{}" });
      const res = await api<{ answer: string; source: string }>(`/tutor`, {
        method: "POST",
        body: JSON.stringify({ mode: "hint", message: `Beri satu petunjuk konsep untuk soal topik ${item.topicId} tanpa mengungkap jawaban.`, topicId: item.topicId, questionId: item.questionId }),
      });
      setItem({ ...item, hintUsed: true });
      setError(null);
      alert(`Petunjuk (${res.source === "ai" ? "AI" : "materi terverifikasi"}): ${res.answer}`);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Petunjuk tidak tersedia");
    }
  }

  async function submit() {
    if (submitting) return;
    setSubmitting(true);
    try {
      await api(`/attempts/${attemptId}/submit`, { method: "POST", body: "{}" });
      router.replace(`/hasil/${attemptId}`);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Gagal mengirim");
      setSubmitting(false);
    }
  }

  async function report() {
    if (!item) return;
    const reason = window.prompt("Alasan laporan (mis. kunci sepertinya salah, soal ambigu):");
    if (!reason) return;
    try {
      await api(`/questions/${item.questionId}/report`, { method: "POST", body: JSON.stringify({ reason }) });
      setReportMsg("Dilaporkan. Soal ini dikeluarkan dari seleksi berikutnya sampai ditinjau.");
    } catch (e) {
      setReportMsg(e instanceof ApiError ? e.message : "Laporan gagal");
    }
  }

  async function mistake(reason: string) {
    if (!item) return;
    await api(`/mistakes/new`, { method: "POST", body: JSON.stringify({ attemptId, position: item.position, reason }) }).catch(() => undefined);
    setReportMsg("Tercatat di jurnal kesalahan.");
  }

  if (error && !meta) return <p role="alert" style={{ color: "var(--danger)" }}>{error}</p>;
  if (!meta || !item) return <p>Memuat soal…</p>;
  const total = meta.navigator.length;

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="text-xl font-extrabold">
          {meta.mode === "cat" ? "Simulasi CAT" : meta.mode === "diagnostic" ? "Diagnostik" : meta.mode === "review" ? "Pengulangan" : "Latihan"} · {item.section}
        </h1>
        {meta.profile.nonstandard && <span className="chip">Nonstandar</span>}
        {meta.freshness === "repeat" && <span className="chip">Pengulangan (bukan CAT segar)</span>}
        <span className="chip">{item.topicId}</span>
        {remaining != null && (
          <span className="chip tnum" aria-live="off">Sisa waktu {fmt(remaining)}</span>
        )}
        <span className="chip tnum">Soal {pos + 1}/{total}</span>
      </div>
      {error && <p role="alert" className="mt-2 text-sm" style={{ color: "var(--danger)" }}>{error}</p>}
      {reportMsg && <p className="mt-2 text-sm" style={{ color: "var(--forest)" }}>{reportMsg}</p>}

      <section className="card mt-4 p-5" aria-label={`Soal ${pos + 1}`}>
        <p className="whitespace-pre-line leading-relaxed">{item.stem}</p>
        <div className="mt-4 flex flex-col gap-2" role="radiogroup" aria-label="Pilihan jawaban">
          {item.options.map((o, i) => {
            const revealed = item.checked || meta.status !== "active";
            const isCorrect = revealed && item.correctOptionId === o.id;
            const isWrongPick = revealed && item.selectedOptionId === o.id && item.correctOptionId && item.correctOptionId !== o.id;
            return (
              <button
                key={o.id}
                role="radio"
                aria-checked={item.selectedOptionId === o.id}
                disabled={item.checked || meta.status !== "active"}
                className={`opt ${isCorrect ? "correct" : ""} ${isWrongPick ? "wrong" : ""}`}
                onClick={() => save(o.id)}
              >
                <span className="letter">{String.fromCharCode(65 + i)}</span>
                <span className="flex-1">{o.text}</span>
                {item.optionScores && <span className="chip tnum">bobot {item.optionScores[o.id]}/5</span>}
              </button>
            );
          })}
        </div>

        {(item.checked || meta.status !== "active") && item.explanation && (
          <div className="mt-4 rounded-xl border border-[#DDE3DD] bg-[#F8F7F4] p-4" aria-label="Pembahasan">
            <p className="font-semibold">Pembahasan terverifikasi — perolehan: <span className="tnum">{item.earnedPoints}/5</span></p>
            <p className="mt-1 whitespace-pre-line text-sm leading-relaxed">{item.explanation}</p>
            {item.optionRationales && (
              <ul className="mt-2 list-disc pl-5 text-sm">
                {item.options.map((o, i) => (
                  <li key={o.id}><strong>{String.fromCharCode(65 + i)}.</strong> {item.optionRationales![o.id]}</li>
                ))}
              </ul>
            )}
            <div className="mt-3 flex flex-wrap gap-2">
              <button className="btn btn-ghost text-sm" onClick={() => mistake("concept")}>Catat: konsep</button>
              <button className="btn btn-ghost text-sm" onClick={() => mistake("carelessness")}>Catat: kurang teliti</button>
              <button className="btn btn-ghost text-sm" onClick={() => mistake("guessed")}>Catat: menebak</button>
              <Link className="btn btn-ghost text-sm" href={`/tutor?questionId=${item.questionId}`}>Tanya tutor</Link>
            </div>
          </div>
        )}

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <button className="btn btn-ghost text-sm" onClick={() => save(item.selectedOptionId, { flagged: !item.flagged })} aria-pressed={item.flagged}>
            {item.flagged ? "Ditandai ★" : "Tandai ☆"}
          </button>
          <label className="text-sm">
            Keyakinan:{" "}
            <select
              className="input inline w-auto py-1"
              value={item.confidence ?? ""}
              onChange={(e) => save(item.selectedOptionId, { confidence: e.target.value ? Number(e.target.value) : null })}
              aria-label="Tingkat keyakinan 1 sampai 5"
            >
              <option value="">—</option>
              {[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
          </label>
          {isPractice && !item.checked && meta.status === "active" && (
            <>
              <button className="btn btn-ghost text-sm" onClick={hint}>Petunjuk</button>
              <button className="btn btn-primary text-sm" onClick={check} disabled={!item.selectedOptionId}>Periksa jawaban</button>
            </>
          )}
          <button className="btn btn-ghost text-sm" onClick={report}>Laporkan soal</button>
        </div>
      </section>

      <div className="mt-4 flex items-center justify-between">
        <button className="btn btn-ghost" disabled={pos === 0} onClick={() => loadItem(pos - 1)}>← Sebelumnya</button>
        {pos < total - 1 ? (
          <button className="btn btn-primary" onClick={() => loadItem(pos + 1)}>Berikutnya →</button>
        ) : meta.status === "active" ? (
          <button className="btn btn-primary" onClick={submit} disabled={submitting}>{submitting ? "Mengirim…" : "Selesaikan & kirim"}</button>
        ) : (
          <Link className="btn btn-primary" href={`/hasil/${attemptId}`}>Lihat hasil</Link>
        )}
      </div>

      <nav className="card mt-4 p-3" aria-label="Navigator soal">
        <div className="flex flex-wrap gap-1.5">
          {meta.navigator.map((n) => (
            <button
              key={n.position}
              onClick={() => loadItem(n.position)}
              aria-label={`Soal ${n.position + 1}${n.answered ? ", terjawab" : ""}${n.flagged ? ", ditandai" : ""}`}
              className="tnum rounded-lg border px-2.5 py-1.5 text-sm font-semibold"
              style={{
                borderColor: n.position === pos ? "var(--forest)" : "var(--border)",
                background: n.checked ? "#e7f2ea" : n.answered ? "#eef5f0" : "#fff",
                color: "var(--ink)",
              }}
            >
              {n.position + 1}{n.flagged ? " ★" : ""}
            </button>
          ))}
        </div>
        {meta.status === "active" && !isPractice && (
          <button className="btn btn-primary mt-3 w-full justify-center" onClick={submit} disabled={submitting}>Kirim sekarang</button>
        )}
        {meta.status === "active" && isPractice && (
          <button className="btn btn-ghost mt-3 w-full justify-center" onClick={submit} disabled={submitting}>Akhiri sesi latihan</button>
        )}
      </nav>
      <p className="mt-3 text-xs" style={{ color: "var(--muted)" }}>Pintasan keyboard: tombol 1–5 memilih opsi, panah kiri/kanan berpindah soal.</p>
      <KeyboardNav onDigit={(d) => { const o = item.options[d - 1]; if (o && !item.checked) save(o.id); }} onPrev={() => pos > 0 && loadItem(pos - 1)} onNext={() => pos < total - 1 && loadItem(pos + 1)} />
    </div>
  );
}

function KeyboardNav({ onDigit, onPrev, onNext }: { onDigit: (d: number) => void; onPrev: () => void; onNext: () => void }) {
  useEffect(() => {
    function handler(e: KeyboardEvent) {
      const target = e.target as HTMLElement;
      if (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT") return;
      if (e.key >= "1" && e.key <= "5") onDigit(Number(e.key));
      if (e.key === "ArrowLeft") onPrev();
      if (e.key === "ArrowRight") onNext();
    }
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [onDigit, onPrev, onNext]);
  return null;
}
