"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { api, ApiError, requestId } from "@/lib/api-client";
import { Icon } from "@/components/Icon";

interface Nav { position: number; answered: boolean; flagged: boolean; topicId: string }
interface Meta {
  id: string; mode: string; status: string; startedAt: string; deadlineAt: string | null; serverNow: string;
  rules: { modeLabel: string; questionCount: number; durationSeconds: number | null; maxScore: number; repeatPackage?: boolean };
  navigator: Nav[];
}
interface Item {
  position: number; questionId: string; revision: number; stem: string;
  options: { id: string; text: string }[];
  selectedOptionId: string | null; flagged: boolean; responseRevision: number; status: string;
}
interface Confirmed { optionId: string | null; flagged: boolean; revision: number }
interface Intent { optionId: string | null; flagged: boolean; requestId: string }
interface SaveResult { revision: number; saved: boolean; duplicate: boolean; optionId: string | null; flagged: boolean }

function fmt(sec: number) {
  const s = Math.max(0, sec);
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}

export default function SkbRunner({ attemptId }: { attemptId: string }) {
  const router = useRouter();
  const [meta, setMeta] = useState<Meta | null>(null);
  const [item, setItem] = useState<Item | null>(null);
  const [pos, setPos] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [remaining, setRemaining] = useState<number | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [answered, setAnswered] = useState<Record<number, boolean>>({});
  const loadRef = useRef(0);
  const confirmedRef = useRef(new Map<number, Confirmed>());
  const desiredRef = useRef(new Map<number, Intent>());
  const inflightRef = useRef(new Map<number, Promise<void>>());
  const failedRef = useRef(new Set<number>());
  const [pendingCount, setPendingCount] = useState(0);
  const [failedCount, setFailedCount] = useState(0);

  const refreshPending = useCallback(() => {
    let n = 0;
    desiredRef.current.forEach((want, p) => {
      const conf = confirmedRef.current.get(p);
      if (!conf || conf.optionId !== want.optionId || conf.flagged !== want.flagged || inflightRef.current.has(p)) n++;
    });
    setPendingCount(n);
    setFailedCount(failedRef.current.size);
  }, []);

  const pump = useCallback((p: number) => {
    if (inflightRef.current.has(p)) return inflightRef.current.get(p)!;
    const run = (async () => {
      for (;;) {
        const want = desiredRef.current.get(p);
        const conf = confirmedRef.current.get(p);
        if (!want || !conf) break;
        if (conf.optionId === want.optionId && conf.flagged === want.flagged) break;
        try {
          const res = await api<SaveResult>(`/skb/attempts/${attemptId}/items/${p}`, {
            method: "PUT",
            body: JSON.stringify({ optionId: want.optionId, flagged: want.flagged, expectedRevision: conf.revision, requestId: want.requestId }),
          });
          confirmedRef.current.set(p, { optionId: res.optionId, flagged: res.flagged, revision: res.revision });
          failedRef.current.delete(p);
          if (res.optionId) setAnswered((prev) => ({ ...prev, [p]: true }));
        } catch (e) {
          if (e instanceof ApiError && e.status === 410) {
            setError("Waktu sesi habis. Sesi difinalisasi dari jawaban yang tersimpan.");
            router.push(`/skb/hasil/${attemptId}`);
            return;
          }
          // Konflik/gagal: tandai belum tersimpan; retry memakai requestId sama.
          failedRef.current.add(p);
          break;
        }
      }
      inflightRef.current.delete(p);
      refreshPending();
    })();
    inflightRef.current.set(p, run);
    refreshPending();
    return run;
  }, [attemptId, refreshPending, router]);

  const loadItem = useCallback(async (p: number) => {
    const ticket = ++loadRef.current;
    try {
      const data = await api<Item>(`/skb/attempts/${attemptId}/items/${p}`);
      if (ticket !== loadRef.current) return;
      setItem(data);
      if (!confirmedRef.current.has(p)) {
        confirmedRef.current.set(p, { optionId: data.selectedOptionId, flagged: data.flagged, revision: data.responseRevision });
      }
      setAnswered((prev) => ({ ...prev, [p]: !!data.selectedOptionId }));
    } catch {
      if (ticket === loadRef.current) setError("Soal gagal dimuat. Coba lagi.");
    }
  }, [attemptId]);

  useEffect(() => {
    api<Meta>(`/skb/attempts/${attemptId}`)
      .then((m) => {
        setMeta(m);
        if (m.status !== "active") router.push(`/skb/hasil/${attemptId}`);
      })
      .catch(() => setError("Sesi gagal dimuat."));
    loadItem(0);
  }, [attemptId, loadItem, router]);

  useEffect(() => {
    if (!meta?.deadlineAt) return;
    const deadline = new Date(meta.deadlineAt).getTime();
    const offset = Date.now() - new Date(meta.serverNow).getTime();
    const tick = () => {
      const left = Math.round((deadline - (Date.now() - offset)) / 1000);
      setRemaining(left);
      if (left <= 0) router.push(`/skb/hasil/${attemptId}`);
    };
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, [meta, attemptId, router]);

  function choose(optionId: string | null, flagged?: boolean) {
    if (!item) return;
    const conf = confirmedRef.current.get(pos) ?? { optionId: item.selectedOptionId, flagged: item.flagged, revision: item.responseRevision };
    const current = desiredRef.current.get(pos) ?? { optionId: conf.optionId, flagged: conf.flagged, requestId: "" };
    const next: Intent = {
      optionId: optionId === undefined ? current.optionId : optionId,
      flagged: flagged === undefined ? current.flagged : flagged,
      requestId: requestId(),
    };
    if (optionId !== undefined) {
      next.optionId = optionId;
      setItem({ ...item, selectedOptionId: optionId });
      setAnswered((prev) => ({ ...prev, [pos]: !!optionId }));
    }
    if (flagged !== undefined) setItem((prev) => (prev ? { ...prev, flagged } : prev));
    desiredRef.current.set(pos, next);
    void pump(pos);
  }

  function go(p: number) {
    if (!meta || p < 0 || p >= meta.navigator.length) return;
    setPos(p);
    void loadItem(p);
  }

  async function submit() {
    if (!meta) return;
    // Flush semua niat simpan dulu (Brief: submit manual menunggu simpan).
    for (const p of [...desiredRef.current.keys()]) await pump(p);
    const total = meta.navigator.length;
    const answeredCount = Object.values(answered).filter(Boolean).length;
    const blank = total - answeredCount;
    if (!window.confirm(`Kirim sesi sekarang? ${blank} soal masih kosong (tetap dihitung dalam penyebut skor).`)) return;
    setSubmitting(true);
    try {
      await api(`/skb/attempts/${attemptId}/submit`, { method: "POST", body: "{}" });
      router.push(`/skb/hasil/${attemptId}`);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Gagal mengirim sesi");
      setSubmitting(false);
    }
  }

  const saveStatus = failedCount > 0 ? "Belum tersimpan" : pendingCount > 0 ? "Menyimpan…" : "Tersimpan";

  if (!meta && !error) return <p className="text-sm muted">Memuat sesi…</p>;
  return (
    <div>
      <header className="mb-4 flex flex-wrap items-center gap-3">
        <div className="flex-1">
          <p className="page-eyebrow">SKB</p>
          <h1 className="page-title">{meta?.rules.modeLabel ?? "Sesi SKB"}</h1>
          <p className="page-subtitle">
            Soal {pos + 1}/{meta?.navigator.length ?? 0}
            {meta?.rules.repeatPackage ? " · Ulangi simulasi" : ""}
          </p>
        </div>
        {remaining !== null && (
          <div className="chip tnum" aria-label="Sisa waktu">
            <Icon name="timer" /> {fmt(remaining)}
          </div>
        )}
        <p role="status" className="chip">{saveStatus}</p>
        {failedCount > 0 && (
          <button type="button" className="btn btn-ghost" onClick={() => { failedRef.current.forEach((p) => void pump(p)); }}>
            Coba lagi
          </button>
        )}
      </header>

      {error && <p role="alert" className="card mb-4 px-4 py-3 text-sm font-semibold text-[var(--danger)]">{error}</p>}

      {item ? (
        <section className="card p-5" aria-label={`Soal ${pos + 1}`}>
          <p className="text-base leading-relaxed">{item.stem}</p>
          <div className="mt-4 flex flex-col gap-2" role="radiogroup" aria-label="Pilihan jawaban">
            {item.options.map((opt) => (
              <label key={opt.id} className="card flex cursor-pointer items-center gap-3 p-3">
                <input
                  type="radio"
                  name={`skb-soal-${pos}`}
                  value={opt.id}
                  checked={item.selectedOptionId === opt.id}
                  onChange={() => choose(opt.id)}
                />
                <span className="font-bold uppercase">{opt.id}.</span>
                <span className="flex-1 text-sm">{opt.text}</span>
              </label>
            ))}
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <button type="button" className="btn btn-ghost" onClick={() => choose(item.selectedOptionId, !item.flagged)} aria-pressed={item.flagged}>
              <Icon name="flag" /> {item.flagged ? "Ditandai" : "Tandai"}
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => choose(null)}>
              Kosongkan
            </button>
          </div>
        </section>
      ) : (
        <p className="text-sm muted">Memuat soal…</p>
      )}

      <nav className="mt-4 flex flex-wrap items-center gap-2" aria-label="Navigasi soal">
        <button type="button" className="btn btn-ghost max-sm:order-1" onClick={() => go(pos - 1)} disabled={pos === 0}>Sebelumnya</button>
        <div className="flex flex-wrap gap-1 sm:flex-1 max-sm:order-4 max-sm:basis-full">
          {meta?.navigator.map((n) => (
            <button
              key={n.position}
              type="button"
              className="btn btn-ghost tnum"
              aria-current={n.position === pos ? "true" : undefined}
              aria-label={`Soal ${n.position + 1}${answered[n.position] ? " (terjawab)" : ""}${n.flagged ? " (ditandai)" : ""}`}
              onClick={() => go(n.position)}
            >
              {n.position + 1}
            </button>
          ))}
        </div>
        <button type="button" className="btn btn-ghost max-sm:order-2" onClick={() => go(pos + 1)} disabled={!meta || pos >= meta.navigator.length - 1}>Berikutnya</button>
        <button type="button" className="btn btn-primary max-sm:order-3" onClick={submit} disabled={submitting}>
          {submitting ? "Mengirim…" : "Kirim sekarang"}
        </button>
      </nav>
    </div>
  );
}
