"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { api, ApiError } from "@/lib/api-client";

interface Due { question_id: string; step: number; due_date: string; topic_id: string; section: string; stem: string }
interface Mistake { id: string; attempt_id: string; position: number; reason: string; note: string | null; status: string; created_at: string }

export default function ReviewPage() {
  const [due, setDue] = useState<Due[]>([]);
  const [mistakes, setMistakes] = useState<Mistake[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api<{ due: Due[] }>("/reviews/due").then((r) => setDue(r.due)).catch((e) => setError(e.message));
    api<{ mistakes: Mistake[] }>("/mistakes").then((r) => setMistakes(r.mistakes)).catch(() => undefined);
  }, []);

  async function startReview() {
    setBusy(true);
    try {
      const res = await api<{ attemptId: string }>("/attempts", { method: "POST", body: JSON.stringify({ mode: "review", count: 20 }) });
      window.location.href = `/latihan/${res.attemptId}`;
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Tidak ada sesi pengulangan");
      setBusy(false);
    }
  }

  return (
    <div>
      <h1 className="text-2xl font-extrabold">Ulangi & jurnal kesalahan</h1>
      {error && <p role="alert" className="mt-2 text-sm" style={{ color: "var(--danger)" }}>{error}</p>}
      <section className="card mt-4 p-4" aria-label="Pengulangan terjadwal">
        <h2 className="font-bold">Jatuh tempo hari ini: <span className="tnum">{due.length}</span> soal</h2>
        <p className="text-sm" style={{ color: "var(--muted)" }}>Interval pengulangan 1 · 3 · 7 · 14 · 30 hari. Jawaban salah mengulang dari awal besok; jawaban benar pada sesi terjadwal menaikkan interval.</p>
        {due.length > 0 ? (
          <>
            <ul className="mt-3 flex flex-col gap-2">
              {due.slice(0, 10).map((d) => (
                <li key={d.question_id} className="rounded-xl border border-[#DDE3DD] p-3 text-sm">
                  <span className="chip">{d.section}</span> <span className="chip">{d.topic_id}</span> <span className="chip">tempo: {d.due_date}</span>
                  <p className="mt-1 line-clamp-2">{d.stem}</p>
                </li>
              ))}
            </ul>
            <button className="btn btn-primary mt-3" onClick={startReview} disabled={busy}>{busy ? "Menyiapkan…" : "Mulai sesi pengulangan"}</button>
          </>
        ) : (
          <p className="mt-2 text-sm">Tidak ada yang jatuh tempo. Selesaikan latihan atau CAT untuk menumbuhkan antrean pengulanganmu.</p>
        )}
      </section>

      <section className="mt-5" aria-label="Jurnal kesalahan">
        <h2 className="text-lg font-bold">Jurnal kesalahan</h2>
        {mistakes.length === 0 ? (
          <p className="mt-2 text-sm" style={{ color: "var(--muted)" }}>Belum ada catatan. Setelah memeriksa jawaban latihan, tandai penyebab kesalahanmu (konsep, hitungan, kurang teliti, waktu, tebakan).</p>
        ) : (
          <ul className="mt-2 flex flex-col gap-2">
            {mistakes.map((m) => (
              <li key={m.id} className="card flex items-center justify-between p-3 text-sm">
                <span>Soal #{m.position + 1} · alasan: <strong>{m.reason}</strong>{m.note ? ` — ${m.note}` : ""}</span>
                <Link className="btn btn-ghost text-sm" href={`/latihan/${m.attempt_id}`}>Tinjau</Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
