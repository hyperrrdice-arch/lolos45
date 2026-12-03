"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/Icon";
import { TOPIC_BY_ID } from "@/domain/exam/taxonomy";
import { api, ApiError } from "@/lib/api-client";

interface Task {
  id: string;
  kind: string;
  topicIds: string[];
  reasonCode: string;
  estimatedMinutes: number;
  targetCount: number | null;
  status: string;
  attemptId: string | null;
}

const STARTABLE: Record<string, { mode: string; runner: string }> = {
  diagnostic: { mode: "diagnostic", runner: "/latihan/" },
  cat: { mode: "cat", runner: "/cat/" },
  review: { mode: "review", runner: "/latihan/" },
  drill: { mode: "practice", runner: "/latihan/" },
  recall: { mode: "practice", runner: "/latihan/" },
};

interface Today {
  date: string;
  day: number;
  profile: { targetTotal: number; dailyMinutes: number };
  plan: { allocatedMinutes: number; tasks: Task[] } | null;
  dueCount: number;
  lastCat: { score: { bySection: Record<string, number>; total: number }; at: string } | null;
  readiness: { sample: number; medianTotal: number | null; label: string };
  weakest: { topicId: string; label: string; mastery: { m: number | null; label: string } }[];
}

const TASKS = {
  diagnostic: { label: "Diagnostik 110 soal", icon: "target" },
  cat: { label: "Simulasi CAT", icon: "timer" },
  analysis: { label: "Analisis hasil", icon: "chart" },
  review: { label: "Pengulangan terjadwal", icon: "rotate" },
  lesson: { label: "Pelajaran", icon: "book" },
  drill: { label: "Latihan soal", icon: "pencil" },
  error_review: { label: "Jurnal kesalahan", icon: "book" },
  plan: { label: "Rencana besok", icon: "calendar" },
  recall: { label: "Pengulangan ringan", icon: "rotate" },
  rest: { label: "Istirahat terencana", icon: "clock" },
} as const;

const REASON_LABEL: Record<string, string> = {
  LOW_MASTERY: "Penguasaan perlu ditingkatkan",
  DUE_REVIEW: "Soal sudah waktunya diulang",
  SLOW_PACE: "Perlu latihan kecepatan",
  NEW_TOPIC: "Topik baru",
  SECTION_GAP: "Seksi di bawah ambang",
  PROGRAM: "Program 45 hari",
};

const dateFormat = new Intl.DateTimeFormat("id-ID", {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "Asia/Jakarta",
});

function taskInfo(task: Task) {
  return TASKS[task.kind as keyof typeof TASKS] ?? { label: "Kegiatan belajar", icon: "check" as const };
}

function taskLink(task: Task) {
  switch (task.kind) {
    case "diagnostic":
      return { href: "/cat", label: "Mulai diagnostik" };
    case "cat":
      return { href: "/cat", label: "Buka simulasi CAT" };
    case "analysis":
      return { href: "/progres", label: "Lihat progres" };
    case "lesson":
      return { href: task.topicIds[0] ? "/belajar/" + task.topicIds[0] : "/belajar", label: "Buka pelajaran" };
    case "review":
      return { href: "/review", label: "Buka pengulangan" };
    case "error_review":
      return { href: "/review", label: "Buka jurnal" };
    case "drill":
    case "recall":
      return { href: "/latihan", label: "Buka latihan" };
    default:
      return null;
  }
}

export default function TodayPage() {
  const router = useRouter();
  const [data, setData] = useState<Today | { profile: null; plan: null } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      setData(await api<Today | { profile: null; plan: null }>("/today"));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Rencana belum bisa dimuat.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function updatePlan(action: "rebuild" | "complete", task?: Task) {
    setBusy(task?.id ?? action);
    setError(null);
    try {
      if (action === "complete" && task) {
        await api("/plans/tasks/" + task.id + "/complete", { method: "POST" });
      } else {
        await api("/plans/rebuild", { method: "POST", body: "{}" });
      }
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Perubahan belum bisa disimpan. Coba lagi.");
    } finally {
      setBusy(null);
    }
  }

  // Brief v1.1 F3: tugas sesi dimulai dari tugasnya sendiri — server membaca
  // topik & target dari tugas, dan sesi yang sama dibuka lagi bila diklik ulang.
  async function startTask(task: Task) {
    const spec = STARTABLE[task.kind];
    if (!spec) return;
    if (task.attemptId) {
      router.push(spec.runner + task.attemptId);
      return;
    }
    setBusy(task.id);
    setError(null);
    try {
      const result = await api<{ attemptId: string }>("/attempts", {
        method: "POST",
        body: JSON.stringify({ mode: spec.mode, planTaskId: task.id }),
      });
      router.push(spec.runner + result.attemptId);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Sesi belum bisa dimulai. Coba lagi.");
      setBusy(null);
    }
  }

  if (loading) return <p role="status" className="muted">Memuat rencana hari ini…</p>;
  if (!data) {
    return (
      <section className="card p-6">
        <h1 className="page-title">Hari Ini</h1>
        <p className="mt-2" role="alert">{error}</p>
        <button className="btn btn-primary mt-4" onClick={() => { setLoading(true); void load(); }}>Muat ulang</button>
      </section>
    );
  }
  if (data.profile === null) {
    return (
      <section className="card p-6">
        <h1 className="page-title">Atur rencana belajarmu</h1>
        <p className="muted mt-2">Tentukan tanggal mulai dan waktu belajar harian agar rencanamu siap.</p>
        <Link className="btn btn-primary mt-4" href="/onboarding">Atur profil <Icon name="arrow" /></Link>
      </section>
    );
  }

  const tasks = data.plan?.tasks ?? [];
  const completed = tasks.filter((task) => task.status === "done");
  const completedMinutes = completed.reduce((total, task) => total + task.estimatedMinutes, 0);
  const nextTask = tasks.find((task) => task.status !== "done" && taskLink(task) && (task.kind !== "review" || data.dueCount > 0));
  const nextLink = nextTask && taskLink(nextTask);
  const lastCat = data.lastCat;

  return (
    <div className="flex flex-col gap-5 sm:gap-6">
      <section className="dashboard-hero" aria-labelledby="today-title">
        <div className="dashboard-hero-art" aria-hidden="true" />
        <div className="dashboard-hero-copy">
          <p className="mb-3 flex items-center gap-2 text-sm font-medium text-white/85">
            <Icon name="calendar" /> <time dateTime={data.date}>{dateFormat.format(new Date(data.date + "T00:00:00+07:00"))}</time>
          </p>
          <h1 id="today-title" className="text-3xl font-bold tracking-tight text-white sm:text-5xl">Hari ke-{data.day} dari 45</h1>
          <p className="mt-3 max-w-sm text-sm leading-relaxed text-white/90 sm:text-base">
            {nextTask
              ? <>{taskInfo(nextTask).label} <span className="whitespace-nowrap">· {nextTask.estimatedMinutes} menit</span></>
              : tasks.length && completed.length === tasks.length
                ? "Seluruh rencana hari ini sudah selesai."
                : "Lihat rencana belajarmu untuk menentukan kegiatan berikutnya."}
          </p>
          <Link className="btn btn-primary mt-5" href={nextLink?.href ?? "#rencana"}>
            {nextLink?.label ?? "Lihat rencana hari ini"} <Icon name="arrow" />
          </Link>
        </div>
      </section>

      <dl className="grid gap-3 sm:grid-cols-3" aria-label="Ringkasan belajar hari ini">
        <div className="card flex items-start gap-3 p-4">
          <span className="icon-tile"><Icon name="checkCircle" /></span>
          <div className="min-w-0">
            <dt className="muted text-sm">Kegiatan selesai</dt>
            <dd className="tnum mt-1 text-2xl leading-none font-bold">{completed.length}<span className="muted text-base font-medium"> / {tasks.length}</span></dd>
            <dd className="muted mt-2 text-sm">{completedMinutes} dari {data.plan?.allocatedMinutes ?? 0} menit rencana</dd>
          </div>
        </div>
        <div className="card flex items-start gap-3 p-4">
          <span className="icon-tile"><Icon name="rotate" /></span>
          <div className="min-w-0">
            <dt className="muted text-sm">Soal untuk diulang</dt>
            <dd className="tnum mt-1 text-2xl leading-none font-bold">{data.dueCount}</dd>
            <dd className="muted mt-2 text-sm">{data.dueCount ? "Sudah waktunya diulang" : "Tidak ada yang jatuh tempo"}</dd>
          </div>
        </div>
        <div className="card flex items-start gap-3 p-4">
          <span className="icon-tile"><Icon name="target" /></span>
          <div className="min-w-0">
            <dt className="muted text-sm">Target skor latihan</dt>
            <dd className="tnum mt-1 text-2xl leading-none font-bold">{data.profile.targetTotal}<span className="muted text-base font-medium"> / 550</span></dd>
            <dd className="muted mt-2 text-sm">{data.profile.dailyMinutes} menit belajar per hari</dd>
          </div>
        </div>
      </dl>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)] lg:gap-6">
        <section id="rencana" className="card min-w-0 scroll-mt-6" aria-labelledby="plan-heading" aria-busy={busy !== null}>
          <div className="flex flex-wrap items-center justify-between gap-3 p-4 sm:p-5">
            <h2 id="plan-heading" className="text-xl font-bold tracking-tight">Rencana hari ini</h2>
            <button type="button" className="btn btn-ghost text-sm" onClick={() => updatePlan("rebuild")} disabled={busy !== null}>
              <Icon name="rotate" /> {busy === "rebuild" ? "Menyusun…" : "Susun ulang"}
            </button>
          </div>
          {error && <p className="mx-4 mb-3 rounded-md bg-[var(--tint)] px-3 py-2 text-sm text-[var(--danger)] sm:mx-5" role="alert">{error}</p>}
          {tasks.length ? (
            <ul className="divide-y divide-[var(--border)] border-t border-[var(--border)]">
              {tasks.map((task) => {
                const info = taskInfo(task);
                const link = taskLink(task);
                const done = task.status === "done";
                const topics = task.topicIds.map((id) => TOPIC_BY_ID.get(id)?.label).filter(Boolean);
                return (
                  <li key={task.id} className="flex items-start gap-3 p-4 sm:p-5">
                    <span className="icon-tile"><Icon name={done ? "check" : info.icon} /></span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-baseline gap-x-2">
                        <p className="font-semibold">{info.label}</p>
                        <span className="muted tnum text-xs">{task.estimatedMinutes} mnt{task.targetCount ? " · " + task.targetCount + " soal" : ""}</span>
                      </div>
                      {topics.length > 0 && <p className="mt-1 text-sm">{topics.join(", ")}</p>}
                      {REASON_LABEL[task.reasonCode] && task.reasonCode !== "PROGRAM" && <p className="muted mt-1 text-sm">{REASON_LABEL[task.reasonCode]}</p>}
                      {done ? <p className="mt-2 text-sm font-medium text-[var(--forest)]">Selesai</p> : STARTABLE[task.kind] ? (
                        <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1">
                          <button type="button" className="btn btn-ghost text-sm" onClick={() => void startTask(task)} disabled={busy !== null}>
                            {busy === task.id ? "Menyiapkan…" : task.attemptId ? "Lanjutkan sesi" : "Mulai sesi"}
                          </button>
                          <span className="muted text-xs">Selesai otomatis saat sesi dikirim.</span>
                        </div>
                      ) : (
                        <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1">
                          {link && <Link className="btn btn-ghost text-sm" href={link.href}>{link.label}</Link>}
                          <button type="button" className="btn btn-ghost text-sm" onClick={() => updatePlan("complete", task)} disabled={busy !== null} aria-label={"Tandai selesai: " + info.label}>
                            {busy === task.id ? "Menyimpan…" : "Tandai selesai"}
                          </button>
                        </div>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : <p className="muted border-t border-[var(--border)] px-4 py-5 text-sm sm:px-5">Belum ada kegiatan yang dijadwalkan.</p>}
        </section>

        <div className="flex min-w-0 flex-col gap-5 lg:gap-6">
          <section className="card p-4 sm:p-5" aria-labelledby="focus-heading">
            <h2 id="focus-heading" className="flex items-center gap-2 text-xl font-bold tracking-tight"><Icon name="compass" /> Fokus belajar</h2>
            {data.weakest.length ? (
              <ul className="mt-3 divide-y divide-[var(--border)]">
                {data.weakest.map((focus) => (
                  <li key={focus.topicId} className="py-3">
                    <Link className="flex min-h-11 items-center justify-between gap-3 rounded-md" href={"/belajar/" + focus.topicId}>
                      <span>
                        <span className="block text-sm font-semibold text-[var(--ink)]">{focus.label}</span>
                        <span className="muted mt-1 block text-xs">
                          {focus.mastery.label}{focus.mastery.m != null ? " · " + Math.round(focus.mastery.m * 100) + "%" : ""}
                        </span>
                      </span>
                      <Icon name="chevron" />
                    </Link>
                  </li>
                ))}
              </ul>
            ) : <p className="muted mt-3 text-sm">Fokus akan tersedia setelah kamu mulai belajar.</p>}
          </section>

          <section className="card p-4 sm:p-5" aria-labelledby="readiness-heading">
            <h2 id="readiness-heading" className="flex items-center gap-2 text-xl font-bold tracking-tight"><Icon name="chart" /> Kesiapan CAT</h2>
            {lastCat ? (
              <div className="mt-3">
                <p className="muted text-sm">Skor CAT atau diagnostik terakhir</p>
                <p className="tnum mt-1 text-3xl font-bold">{lastCat.score.total}</p>
                <dl className="mt-3 grid grid-cols-3 gap-2 text-sm">
                  {(["TWK", "TIU", "TKP"] as const).map((section) => (
                    <div key={section} className="rounded-md bg-[var(--tint)] px-2 py-2 text-center">
                      <dt className="muted text-xs">{section}</dt>
                      <dd className="tnum font-semibold">{lastCat.score.bySection[section]}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            ) : <p className="muted mt-3 text-sm">Belum ada hasil CAT atau diagnostik.</p>}
            <p className="muted mt-4 text-sm leading-relaxed">
              {data.readiness.label}
              {data.readiness.medianTotal != null ? " · Median " + data.readiness.medianTotal + "/550" : " · " + data.readiness.sample + " CAT segar"}
            </p>
            <Link className="btn btn-ghost mt-3 text-sm" href="/progres">Lihat progres <Icon name="arrow" /></Link>
          </section>
        </div>
      </div>
    </div>
  );
}
