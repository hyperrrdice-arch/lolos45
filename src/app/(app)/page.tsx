"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { api, ApiError } from "@/lib/api-client";

interface Task { id: string; kind: string; topicIds: string[]; reasonCode: string; estimatedMinutes: number; targetCount: number | null; status: string }
interface Today {
  date: string; day: number;
  profile: { targetTotal: number; dailyMinutes: number } | null;
  plan: { allocatedMinutes: number; tasks: Task[] } | null;
  dueCount: number;
  lastCat: { score: { bySection: Record<string, number>; total: number }; at: string } | null;
  readiness: { status: string; sample: number; medianTotal: number | null; label: string };
  weakest: { topicId: string; label: string; mastery: { m: number | null; label: string } }[];
}

const KIND_LABEL: Record<string, string> = {
  diagnostic: "Diagnostik 110 soal", cat: "Simulasi CAT", analysis: "Analisis hasil", review: "Pengulangan terjadwal",
  lesson: "Pelajaran", drill: "Latihan soal", error_review: "Jurnal kesalahan", plan: "Susun rencana besok",
  recall: "Recall ringan", rest: "Istirahat terencana",
};
const REASON_LABEL: Record<string, string> = {
  LOW_MASTERY: "Penguasaan rendah", DUE_REVIEW: "Jatuh tempo pengulangan", SLOW_PACE: "Tempo lambat",
  NEW_TOPIC: "Topik baru", SECTION_GAP: "Seksi di bawah ambang", PROGRAM: "Program 45 hari",
};

export default function TodayPage() {
  const [data, setData] = useState<Today | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function load() {
    try { setData(await api<Today>("/today")); } catch (e) { setError(e instanceof ApiError ? e.message : "Gagal memuat"); }
  }
  useEffect(() => { load(); }, []);

  async function complete(task: Task) {
    await api(`/plans/tasks/${task.id}/complete`, { method: "POST" });
    load();
  }
  async function rebuild() {
    await api("/plans/rebuild", { method: "POST", body: JSON.stringify({}) });
    load();
  }

  if (error) return <p role="alert" style={{ color: "var(--danger)" }}>{error}</p>;
  if (!data) return <p>Memuat rencana hari ini…</p>;
  const doneMinutes = data.plan?.tasks.filter((t) => t.status === "done").reduce((s, t) => s + t.estimatedMinutes, 0) ?? 0;

  return (
    <div>
      <h1 className="text-2xl font-extrabold">Hari ke-{data.day} dari 45</h1>
      <p className="text-sm" style={{ color: "var(--muted)" }}>{data.date} · target latihan {data.profile?.targetTotal}/550 · anggaran {data.profile?.dailyMinutes} menit</p>

      {data.lastCat && (
        <section className="card mt-4 p-4" aria-label="Hasil simulasi terakhir">
          <p className="text-sm font-semibold">Simulasi terakhir: total <span className="tnum">{data.lastCat.score.total}</span></p>
          <p className="tnum text-sm" style={{ color: "var(--muted)" }}>
            TWK {data.lastCat.score.bySection.TWK}/150 · TIU {data.lastCat.score.bySection.TIU}/175 · TKP {data.lastCat.score.bySection.TKP}/225
          </p>
          <p className="mt-1 text-sm">{data.readiness.label}{data.readiness.medianTotal != null ? ` — median ${data.readiness.medianTotal}` : ` (n=${data.readiness.sample})`}</p>
        </section>
      )}
      {!data.lastCat && (
        <section className="card mt-4 p-4">
          <p className="font-semibold">Belum ada baseline</p>
          <p className="text-sm" style={{ color: "var(--muted)" }}>Mulai dengan diagnostik agar rencana menyesuaikan titik awalmu. Hasilnya adalah bukti latihan, bukan prediksi kelulusan.</p>
        </section>
      )}

      <section className="mt-5" aria-label="Rencana hari ini">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold">Rencana hari ini</h2>
          <button className="btn btn-ghost text-sm" onClick={rebuild}>Susun ulang sisa hari</button>
        </div>
        <p className="text-sm" style={{ color: "var(--muted)" }}>Selesai {doneMinutes} dari {data.plan?.allocatedMinutes ?? 0} menit · {data.dueCount} soal jatuh tempo untuk diulang</p>
        <ul className="mt-3 flex flex-col gap-2">
          {data.plan?.tasks.map((t) => (
            <li key={t.id} className="card flex items-center gap-3 p-3">
              <div className="flex-1">
                <p className="font-semibold">{KIND_LABEL[t.kind] ?? t.kind} <span className="tnum text-sm font-normal" style={{ color: "var(--muted)" }}>· {t.estimatedMinutes} mnt{t.targetCount ? ` · ${t.targetCount} soal` : ""}</span></p>
                <p className="text-xs" style={{ color: "var(--muted)" }}>{REASON_LABEL[t.reasonCode] ?? t.reasonCode}{t.topicIds.length ? ` · ${t.topicIds.join(", ")}` : ""}</p>
              </div>
              {t.status === "done" ? (
                <span className="chip">Selesai</span>
              ) : t.kind === "diagnostic" || t.kind === "cat" ? (
                <Link className="btn btn-primary text-sm" href="/cat">Mulai</Link>
              ) : t.kind === "lesson" ? (
                <Link className="btn btn-ghost text-sm" href={t.topicIds[0] ? `/belajar/${t.topicIds[0]}` : "/belajar"}>Buka</Link>
              ) : t.kind === "review" ? (
                <Link className="btn btn-ghost text-sm" href="/review">Buka</Link>
              ) : (
                <>
                  <Link className="btn btn-ghost text-sm" href="/latihan">Latihan</Link>
                  <button className="btn btn-ghost text-sm" onClick={() => complete(t)}>Tandai selesai</button>
                </>
              )}
            </li>
          ))}
        </ul>
      </section>

      <section className="mt-5" aria-label="Fokus terlemah">
        <h2 className="text-lg font-bold">Fokus terlemah</h2>
        <ul className="mt-2 flex flex-col gap-2">
          {data.weakest.map((w) => (
            <li key={w.topicId} className="card flex items-center justify-between p-3">
              <span>{w.label} <span className="text-sm" style={{ color: "var(--muted)" }}>— {w.mastery.label}{w.mastery.m != null ? ` (${Math.round(w.mastery.m * 100)}%)` : ""}</span></span>
              <Link className="btn btn-ghost text-sm" href={`/belajar/${w.topicId}`}>Pelajari</Link>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
