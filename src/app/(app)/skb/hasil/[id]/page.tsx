"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { api } from "@/lib/api-client";

interface ResultItem {
  position: number; stem: string; topicId: string;
  options: { id: string; text: string }[];
  selectedOptionId: string | null; answerOptionId: string; explanation: string;
  rationales: Record<string, string>; earnedPoints: number | null;
}
interface Result {
  mode: string; status: string;
  rules: { modeLabel: string; repeatPackage?: boolean; profileLabel: string };
  result: { totalItems: number; correct: number; blank: number; points: number; maxPoints: number; percent: number };
  items: ResultItem[];
  qualityNotes: { position: number; note: string }[];
}

export default function SkbResultPage() {
  const params = useParams<{ id: string }>();
  const [data, setData] = useState<Result | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api<Result>(`/skb/attempts/${params.id}/result`).then(setData).catch(() => setError("Hasil gagal dimuat."));
  }, [params.id]);

  if (!data && !error) return <p className="text-sm muted">Memuat hasil…</p>;
  if (!data) return <p role="alert" className="text-sm font-semibold text-[var(--danger)]">{error}</p>;
  const r = data.result;

  return (
    <div>
      <header className="mb-6">
        <p className="page-eyebrow">SKB · Hasil</p>
        <h1 className="page-title">{data.rules.modeLabel}</h1>
        <p className="page-subtitle">{data.rules.profileLabel}{data.rules.repeatPackage ? " · Ulangi simulasi" : ""}</p>
      </header>

      <section className="card p-5" aria-label="Ringkasan skor">
        <p className="text-sm muted">Skor latihan (nilai mentah sesi ini)</p>
        <p className="tnum mt-1 text-3xl font-extrabold">{r.points}<span className="text-base font-semibold muted">/{r.maxPoints}</span></p>
        <p className="mt-1 text-sm">
          Benar {r.correct} dari {r.totalItems} soal ({r.percent}%) · kosong {r.blank} soal (tetap dihitung dalam penyebut).
        </p>
      </section>

      {data.qualityNotes.length > 0 && (
        <section className="card mt-4 p-5" aria-label="Catatan kualitas">
          <h2 className="font-bold">Catatan kualitas</h2>
          <ul className="mt-2 flex flex-col gap-1 text-sm">
            {data.qualityNotes.map((n) => (
              <li key={n.position}>Soal {n.position + 1}: {n.note}</li>
            ))}
          </ul>
        </section>
      )}

      <section className="mt-4 flex flex-col gap-4" aria-label="Pembahasan per soal">
        {data.items.map((item) => (
          <article key={item.position} className="card p-5">
            <h2 className="font-bold">Soal {item.position + 1}</h2>
            <p className="mt-2 text-sm leading-relaxed">{item.stem}</p>
            <ul className="mt-3 flex flex-col gap-2 text-sm">
              {item.options.map((opt) => {
                const isKey = opt.id === item.answerOptionId;
                const isMine = opt.id === item.selectedOptionId;
                return (
                  <li key={opt.id} className="card flex gap-2 p-3">
                    <span className="font-bold uppercase">{opt.id}.</span>
                    <span className="flex-1">{opt.text}</span>
                    {isKey && <span className="chip">Kunci</span>}
                    {isMine && <span className="chip">{isKey ? "Jawabanmu · benar" : "Jawabanmu"}</span>}
                  </li>
                );
              })}
            </ul>
            {!item.selectedOptionId && <p className="mt-2 text-sm muted">Tidak dijawab (0 poin).</p>}
            <p className="mt-3 text-sm"><strong>Pembahasan:</strong> {item.explanation}</p>
            <ul className="mt-2 flex flex-col gap-1 text-xs muted">
              {item.options.map((opt) => (
                <li key={opt.id}><span className="uppercase">{opt.id}</span>: {item.rationales[opt.id] ?? "—"}</li>
              ))}
            </ul>
          </article>
        ))}
      </section>

      <p className="mt-5 flex gap-3 text-sm">
        <Link href="/skb" className="btn btn-primary">Latihan berikutnya</Link>
        <Link href="/skb/progres" className="btn btn-ghost">Lihat progres</Link>
      </p>
    </div>
  );
}
