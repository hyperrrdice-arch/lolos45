"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { api, ApiError, requestId } from "@/lib/api-client";
import { Icon } from "@/components/Icon";
import { TOPICS } from "@/domain/exam/taxonomy";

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
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const itemLoadRef = useRef(0);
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
      const sequence = ++itemLoadRef.current;
      const it = await api<Item>(`/attempts/${attemptId}/items/${p}`);
      if (sequence === itemLoadRef.current) {
        setItem(it);
        setPos(p);
      }
    },
    [attemptId],
  );

  useEffect(() => {
    loadMeta()
      .then(() => loadItem(0))
      .catch((e) => setError(e instanceof ApiError ? e.message : "Gagal memuat sesi"));
  }, [attemptId, loadMeta, loadItem]);

  useEffect(() => {
    if (!meta?.deadlineAt || meta.status !== "active") return;
    const t = setInterval(() => {
      const left = Math.ceil((new Date(meta.deadlineAt!).getTime() - (Date.now() + offsetRef.current)) / 1000);
      setRemaining(left);
      if (left <= 0) {
        clearInterval(t);
        void submit(true);
      }
    }, 500);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [meta?.deadlineAt, meta?.status]);

  async function save(optionId: string | null, extra?: { flagged?: boolean; confidence?: number | null }) {
    if (!item || meta?.status !== "active" || savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    setError(null);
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
      setItem((current) => current?.position === item.position ? {
        ...current,
        selectedOptionId: optionId,
        responseRevision: res.revision,
        flagged: extra?.flagged ?? item.flagged,
        confidence: extra?.confidence !== undefined ? extra.confidence : item.confidence,
      } : current);
      setMeta((m) => (m ? { ...m, navigator: m.navigator.map((n) => (n.position === item.position ? { ...n, answered: !!optionId, flagged: extra?.flagged ?? n.flagged } : n)) } : m));
    } catch (e) {
      if (e instanceof ApiError && e.status === 409) {
        await loadItem(item.position);
        setError("Jawaban tersimpan dari sesi lain dimuat ulang.");
      } else if (e instanceof ApiError && e.status === 410) {
        router.replace(`/hasil/${attemptId}`);
      } else setError(e instanceof ApiError ? e.message : "Jawaban belum tersimpan. Pilih ulang untuk mencoba lagi.");
    } finally {
      savingRef.current = false;
      setSaving(false);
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

  async function submit(expired = false) {
    if (submitting || (!expired && savingRef.current)) return;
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

  if (error && (!meta || !item)) return <p role="alert" className="card p-4 text-sm text-[var(--danger)]">{error}</p>;
  if (!meta || !item) return <p role="status" className="muted p-4">Memuat soal…</p>;
  const total = meta.navigator.length;
  const active = meta.status === "active";
  const answered = meta.navigator.filter((question) => question.answered).length;
  const flagged = meta.navigator.filter((question) => question.flagged).length;
  const sections = [...new Set(meta.navigator.map((question) => question.section))];
  const title = meta.mode === "cat" ? "Simulasi CAT" : meta.mode === "diagnostic" ? "Diagnostik" : meta.mode === "review" ? "Pengulangan" : "Latihan";
  const topic = TOPICS.find(({ id }) => id === item.topicId)?.label ?? item.topicId;

  return (
    <div className="runner-view">
      <header className="sticky top-0 z-10 mb-4 rounded-2xl bg-[var(--navy)] px-4 py-3 text-white shadow-sm sm:px-5 sm:py-4">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-lg font-bold leading-tight sm:text-xl">{title}</h1>
            <p className="tnum mt-1 text-sm text-[#c4dadc]">Soal {pos + 1}/{total} · {item.section}<span role="status">{saving ? " · Menyimpan…" : ""}</span></p>
          </div>
          {active && remaining != null && (
            <div className="shrink-0 rounded-xl border border-white/20 bg-white/10 px-3 py-1.5">
              <p className="text-xs text-[#c4dadc]">Sisa waktu</p>
              <div className="tnum flex items-center gap-1.5 text-lg font-bold">
                <Icon name="timer" />
                <span>{fmt(remaining)}</span>
              </div>
            </div>
          )}
          {!active && <Link className="rounded-xl border border-white/30 px-3 py-2 text-sm font-semibold text-white" href={"/hasil/" + attemptId}>Lihat hasil</Link>}
        </div>
        <progress
          aria-label="Soal terjawab"
          className="mt-3 block h-1 w-full overflow-hidden rounded-full accent-[#8ed5bd]"
          max={total}
          value={answered}
        />
      </header>

      {error && <p role="alert" className="card mb-3 p-3 text-sm text-[var(--danger)]">{error}</p>}
      {reportMsg && <p role="status" className="card mb-3 p-3 text-sm text-[var(--forest)]">{reportMsg}</p>}

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(250px,0.42fr)]">
        <div className="min-w-0">
          <section className="card p-4 sm:p-6" aria-label={"Soal " + (pos + 1)}>
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <span className="chip">{topic}</span>
              {meta.profile.nonstandard && <span className="chip">Nonstandar</span>}
              {meta.freshness === "repeat" && <span className="chip">Pengulangan</span>}
            </div>
            <p className="whitespace-pre-line text-base font-medium leading-relaxed sm:text-lg">{item.stem}</p>
            <div className="mt-5 space-y-2" role="radiogroup" aria-label="Pilihan jawaban">
              {item.options.map((option, index) => {
                const selected = item.selectedOptionId === option.id;
                const revealed = item.checked || !active;
                const correct = revealed && item.correctOptionId === option.id;
                const wrong = revealed && selected && item.correctOptionId != null && item.correctOptionId !== option.id;
                return (
                  <button
                    key={option.id}
                    role="radio"
                    aria-checked={selected}
                    disabled={item.checked || !active || saving || submitting}
                    className={
                      "group flex min-h-12 w-full items-center gap-3 rounded-xl border px-3 py-2.5 text-left transition-colors sm:px-4 "
                      + (wrong ? "border-[var(--danger)] bg-[#fff4f3] " : correct || selected ? "border-[var(--forest)] bg-[var(--tint)] " : "border-[var(--border)] bg-[var(--surface)] enabled:hover:border-[var(--forest)] ")
                    }
                    onClick={() => save(option.id)}
                  >
                    <span className={
                      "grid size-8 shrink-0 place-items-center rounded-md text-sm font-bold "
                      + (correct || selected && !wrong ? "bg-[var(--forest)] text-white" : "bg-[var(--tint)] text-[var(--ink)]")
                    }>
                      {String.fromCharCode(65 + index)}
                    </span>
                    <span className="min-w-0 flex-1 break-words text-sm leading-snug sm:text-base">{option.text}</span>
                    {item.optionScores && <span className="chip tnum shrink-0">{item.optionScores[option.id]}/5</span>}
                    {correct && <span className="text-[var(--forest)]" role="img" aria-label="Jawaban benar"><Icon name="checkCircle" /></span>}
                    {wrong && <span className="text-xs font-semibold text-[var(--danger)]">Keliru</span>}
                  </button>
                );
              })}
            </div>

            {(item.checked || !active) && item.explanation && (
              <div className="mt-5 rounded-xl border border-[var(--border)] bg-[var(--tint)] p-4" aria-label="Pembahasan">
                <p className="flex flex-wrap items-center justify-between gap-2 font-semibold">
                  <span>Pembahasan terverifikasi</span>
                  <span className="chip tnum">{item.earnedPoints}/5</span>
                </p>
                <p className="mt-2 whitespace-pre-line text-sm leading-relaxed">{item.explanation}</p>
                {item.optionRationales && (
                  <ul className="mt-3 space-y-1.5 text-sm">
                    {item.options.map((option, index) => (
                      <li key={option.id}><strong>{String.fromCharCode(65 + index)}.</strong> {item.optionRationales?.[option.id]}</li>
                    ))}
                  </ul>
                )}
                <div className="mt-4 flex flex-wrap gap-2">
                  <button className="btn btn-ghost text-sm" onClick={() => mistake("concept")}>Catat: konsep</button>
                  <button className="btn btn-ghost text-sm" onClick={() => mistake("carelessness")}>Catat: kurang teliti</button>
                  <button className="btn btn-ghost text-sm" onClick={() => mistake("guessed")}>Catat: menebak</button>
                  <Link className="btn btn-ghost text-sm" href={"/tutor?questionId=" + item.questionId}>Tanya tutor</Link>
                </div>
              </div>
            )}

            <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-[var(--border)] pt-4">
              {active && !item.checked && (
                <>
                  <button className="btn btn-ghost text-sm" onClick={() => save(item.selectedOptionId, { flagged: !item.flagged })} disabled={saving || submitting} aria-pressed={item.flagged}>
                    <Icon name="flag" /> {item.flagged ? "Ditandai" : "Tandai"}
                  </button>
                  <label className="flex items-center gap-2 text-sm">
                    Keyakinan
                    <select
                      className="input input-inline py-1"
                      value={item.confidence ?? ""}
                      onChange={(e) => save(item.selectedOptionId, { confidence: e.target.value ? Number(e.target.value) : null })}
                      aria-label="Tingkat keyakinan 1 sampai 5"
                      disabled={saving || submitting}
                    >
                      <option value="">—</option>
                      {[1, 2, 3, 4, 5].map((number) => <option key={number} value={number}>{number}</option>)}
                    </select>
                  </label>
                </>
              )}
              {isPractice && !item.checked && active && (
                <>
                  <button className="btn btn-ghost text-sm" onClick={hint}>Petunjuk</button>
                  <button className="btn btn-primary text-sm" onClick={check} disabled={!item.selectedOptionId || saving || submitting}>Periksa jawaban</button>
                </>
              )}
              <button className="btn btn-ghost text-sm" onClick={report}>Laporkan soal</button>
            </div>
          </section>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <button className="btn btn-ghost" disabled={pos === 0 || saving || submitting} onClick={() => loadItem(pos - 1)}>← Sebelumnya</button>
            {pos < total - 1 ? (
              <button className="btn btn-primary" disabled={saving || submitting} onClick={() => loadItem(pos + 1)}>Berikutnya <Icon name="arrow" /></button>
            ) : active ? (
              <button className="btn btn-primary" onClick={() => submit()} disabled={submitting || saving}>{submitting ? "Mengirim…" : "Selesaikan & kirim"}</button>
            ) : (
              <Link className="btn btn-primary" href={"/hasil/" + attemptId}>Lihat hasil</Link>
            )}
          </div>
        </div>

        <nav className="card p-4 lg:sticky lg:top-28" aria-label="Navigator soal">
          <div className="flex items-center gap-2">
            <span className="icon-tile"><Icon name="grid" /></span>
            <div>
              <p className="font-bold">Navigator soal</p>
              <p className="muted tnum text-xs">{answered} terjawab · {total - answered} kosong · {flagged} ditandai</p>
            </div>
          </div>
          {active && !isPractice && (
            <button className="btn btn-primary mt-4 w-full justify-center" onClick={() => submit()} disabled={submitting || saving}>Kirim sekarang</button>
          )}
          {active && isPractice && (
            <button className="btn btn-ghost mt-4 w-full justify-center" onClick={() => submit()} disabled={submitting || saving}>Akhiri sesi latihan</button>
          )}
          <div className="mt-4 space-y-3 lg:max-h-[50vh] lg:overflow-auto lg:p-1">
            {sections.map((section) => (
              <div key={section}>
                <p className="muted mb-1.5 text-xs font-bold">{section}</p>
                <div className="grid grid-cols-[repeat(auto-fill,minmax(2.3rem,1fr))] gap-1.5">
                  {meta.navigator.filter((question) => question.section === section).map((question) => (
                    <button
                      key={question.position}
                      disabled={saving || submitting}
                      onClick={() => loadItem(question.position)}
                      aria-current={question.position === pos ? "step" : undefined}
                      aria-label={"Soal " + (question.position + 1) + (question.answered ? ", terjawab" : "") + (question.flagged ? ", ditandai" : "")}
                      className={
                        "tnum relative min-h-11 min-w-0 rounded-lg border text-xs font-semibold "
                        + (question.position === pos ? "border-[var(--forest)] bg-[var(--forest)] text-white " : question.answered || question.checked ? "border-[var(--border)] bg-[var(--tint)] " : "border-[var(--border)] bg-[var(--surface)] ")
                      }
                    >
                      {question.position + 1}
                      {question.flagged && (
                        <span aria-hidden="true" className={"absolute right-0.5 top-0 text-[9px] " + (question.position === pos ? "text-white" : "text-[var(--amber)]")}>★</span>
                      )}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </nav>
      </div>

      <p className="muted mt-3 hidden text-xs sm:block">Pintasan keyboard: 1–5 untuk memilih opsi, panah kiri atau kanan untuk berpindah.</p>
      <KeyboardNav onDigit={(digit) => { const option = item.options[digit - 1]; if (option && !item.checked) save(option.id); }} onPrev={() => !savingRef.current && pos > 0 && loadItem(pos - 1)} onNext={() => !savingRef.current && pos < total - 1 && loadItem(pos + 1)} />
    </div>
  );
}

function KeyboardNav({ onDigit, onPrev, onNext }: { onDigit: (d: number) => void; onPrev: () => void; onNext: () => void }) {
  useEffect(() => {
    function handler(e: KeyboardEvent) {
      if (e.altKey || e.ctrlKey || e.metaKey || e.isComposing) return;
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
