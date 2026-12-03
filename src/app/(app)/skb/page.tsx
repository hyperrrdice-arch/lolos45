"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { api, ApiError, requestId } from "@/lib/api-client";
import { Icon } from "@/components/Icon";

interface TrackInfo {
  trackRevisionId: string; code: string; title: string; verificationStatus: string;
  questionCount: number | null; durationSeconds: number | null; profileLabel: string;
}
interface Target {
  id: string; trackRevisionId: string | null; trackTitle: string | null; profileLabel: string | null;
  positionName: string | null; agency: string | null; procurementYear: number | null;
  level: string | null; verificationStatus: string;
}
interface TopicInfo {
  topicId: string; slug: string; label: string; coverageLabel: string; competency: string;
  lessonSlug: string | null; learningFamilies: number; simulationFamilies: number;
}

const OFFICIAL_LINKS = [
  { href: "https://sscasn.bkn.go.id/", label: "SSCASN BKN — portal resmi pendaftaran" },
  { href: "https://www.bkn.go.id/", label: "BKN — materi pokok SKB & ketentuan CAT" },
  { href: "https://jdih.menpan.go.id/", label: "JDIH KemenPANRB — regulasi seleksi" },
];

function verificationLabel(status: string): string {
  if (status === "verified") return "Terverifikasi";
  if (status === "verified_fixture") return "Fixture sintetis terverifikasi";
  return "Belum terverifikasi";
}

export default function SkbHome() {
  const router = useRouter();
  const [target, setTarget] = useState<Target | null | undefined>(undefined);
  const [tracks, setTracks] = useState<TrackInfo[]>([]);
  const [topics, setTopics] = useState<TopicInfo[]>([]);
  const [trackMeta, setTrackMeta] = useState<{ verificationStatus: string; questionCount: number | null } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [shortStock, setShortStock] = useState<Record<string, number>>({});
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    api<{ target: Target | null; tracks: TrackInfo[] }>("/skb/target")
      .then(({ target: t, tracks: tr }) => {
        setTarget(t);
        setTracks(tr);
        if (t?.trackRevisionId) {
          return api<{ topics: TopicInfo[]; verificationStatus: string; questionCount: number | null }>(`/skb/tracks/${t.trackRevisionId}/topics`)
            .then((res) => {
              setTopics(res.topics);
              setTrackMeta({ verificationStatus: res.verificationStatus, questionCount: res.questionCount });
            });
        }
      })
      .catch(() => setError("Data SKB gagal dimuat."));
  }, []);

  const start = useCallback(async (mode: "practice" | "timed_practice" | "simulation", topicId: string | undefined, count: number) => {
    if (!target?.trackRevisionId) return;
    const key = mode + (topicId ?? "");
    setBusy(key);
    setError(null);
    try {
      const res = await api<{ attemptId: string }>("/skb/attempts", {
        method: "POST",
        body: JSON.stringify({ mode, trackRevisionId: target.trackRevisionId, topicId, count: mode === "simulation" ? undefined : count, requestId: requestId() }),
      });
      router.push(`/skb/latihan/${res.attemptId}`);
    } catch (e) {
      if (e instanceof ApiError && e.code === "INSUFFICIENT_BANK" && topicId) {
        const details = e.details as { available: number };
        setShortStock((prev) => ({ ...prev, [topicId]: details.available }));
      } else {
        setError(e instanceof ApiError ? e.message : "Gagal memulai sesi");
      }
      setBusy(null);
    }
  }, [router, target]);

  if (target === undefined && !error) return <p className="text-sm muted">Memuat SKB…</p>;

  return (
    <div>
      <header className="mb-6">
        <p className="page-eyebrow">Seleksi Kompetensi Bidang</p>
        <h1 className="page-title">Eksplorasi SKB</h1>
        <p className="page-subtitle">
          SKB dihitung per jabatan: pilih target, baca materi, lalu latihan dengan pembahasan. Hasil di sini adalah
          hasil latihan per mode — bukan prediksi kelulusan.
        </p>
      </header>

      {error && <p role="alert" className="card mb-4 px-4 py-3 text-sm font-semibold text-[var(--danger)]">{error}</p>}

      {!target && (
        <section className="card p-5" aria-labelledby="skb-no-target">
          <h2 id="skb-no-target" className="text-lg font-bold">Belum pilih target</h2>
          <p className="mt-2 text-sm">
            Kamu belum memilih target SKB. Jelajahi dulu panduan dan tautan resmi, lalu tetapkan target —
            target manual akan berlabel <strong>belum terverifikasi</strong> sampai profilnya terbukti.
          </p>
          <ul className="mt-3 flex flex-col gap-2 text-sm">
            {OFFICIAL_LINKS.map((l) => (
              <li key={l.href}>
                <a className="font-semibold text-[var(--forest)] underline" href={l.href} target="_blank" rel="noreferrer">{l.label}</a>
              </li>
            ))}
          </ul>
          <Link href="/skb/target" className="btn btn-primary mt-4 inline-flex">Pilih target SKB</Link>
          {tracks.length > 0 && (
            <div className="mt-5">
              <h3 className="font-semibold">Profil yang tersedia</h3>
              <ul className="mt-2 flex flex-col gap-2">
                {tracks.map((t) => (
                  <li key={t.trackRevisionId} className="card flex flex-wrap items-center gap-2 p-3 text-sm">
                    <Icon name="target" />
                    <span className="flex-1"><strong>{t.title}</strong> — {t.profileLabel}</span>
                    <span className="chip">{verificationLabel(t.verificationStatus)}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      )}

      {target && !target.trackRevisionId && (
        <section className="card p-5" aria-labelledby="skb-manual">
          <h2 id="skb-manual" className="text-lg font-bold">
            Target: {target.positionName ?? "Target manual"} {target.agency ? `· ${target.agency}` : ""}
          </h2>
          <p className="mt-2 text-sm">
            Status: <span className="chip">Belum terverifikasi</span> — target ini dicatat manual dan belum tertaut
            ke profil materi terbit, jadi materi dan soal belum tersedia untuk target ini.
          </p>
          <Link href="/skb/target" className="btn btn-ghost mt-4 inline-flex">Ubah target</Link>
        </section>
      )}

      {target?.trackRevisionId && (
        <>
          <section className="card p-5" aria-labelledby="skb-current">
            <div className="flex flex-wrap items-center gap-2">
              <h2 id="skb-current" className="flex-1 text-lg font-bold">{target.trackTitle ?? "Target SKB"}</h2>
              <span className="chip">{verificationLabel(trackMeta?.verificationStatus ?? target.verificationStatus)}</span>
              <Link href="/skb/target" className="btn btn-ghost">Ubah target</Link>
              <Link href="/skb/progres" className="btn btn-ghost">Progres SKB</Link>
            </div>
            <p className="mt-1 text-sm muted">{target.profileLabel}</p>
            <div className="mt-4 flex flex-wrap items-center gap-3">
              {trackMeta?.questionCount ? (
                <>
                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={busy !== null}
                    onClick={() => start("simulation", undefined, 0)}
                  >
                    Mulai simulasi penuh ({trackMeta.questionCount} soal)
                  </button>
                  <span className="text-sm muted">Simulasi memakai cadangan soal terpisah dari latihan. Sesi pengulangan paket ditandai.</span>
                </>
              ) : (
                <span className="text-sm muted">
                  Track ini tidak memiliki simulasi resmi — format CAT-nya tidak terverifikasi untuk jabatan tertentu.
                  Yang tersedia adalah latihan dan latihan bertimer per topik di bawah.
                </span>
              )}
            </div>
          </section>

          <section className="mt-4 grid gap-4" aria-label="Topik SKB">
            {topics.map((t) => {
              const available = shortStock[t.topicId];
              return (
                <article key={t.topicId} className="card p-5">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="flex-1 font-bold">{t.label}</h3>
                    <span className="chip">{t.coverageLabel}</span>
                    <span className="chip tnum">{t.learningFamilies} soal latihan</span>
                  </div>
                  <p className="mt-1 text-sm muted">{t.competency}</p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {t.lessonSlug ? (
                      <Link href={`/skb/materi/${t.lessonSlug}`} className="btn btn-ghost">Baca materi</Link>
                    ) : (
                      <span className="text-sm muted">Materi belum tersedia untuk topik ini.</span>
                    )}
                    {t.learningFamilies > 0 && available === undefined && (
                      <>
                        <button type="button" className="btn btn-primary" disabled={busy !== null} onClick={() => start("practice", t.topicId, 10)}>
                          Latihan 10 soal
                        </button>
                        <button type="button" className="btn btn-ghost" disabled={busy !== null} onClick={() => start("timed_practice", t.topicId, 10)}>
                          Latihan bertimer
                        </button>
                      </>
                    )}
                    {available !== undefined && available > 0 && (
                      <>
                        <p role="status" className="w-full text-sm font-semibold">Tersedia {available} dari 10 soal pada topik ini.</p>
                        <button type="button" className="btn btn-primary" disabled={busy !== null} onClick={() => start("practice", t.topicId, available)}>
                          Mulai {available} soal
                        </button>
                      </>
                    )}
                    {t.learningFamilies === 0 && (
                      <p role="status" className="w-full text-sm">
                        Stok soal topik ini 0 — belum ada latihan untuk topik ini. Coba topik lain pada profil yang sama.
                      </p>
                    )}
                  </div>
                </article>
              );
            })}
          </section>
        </>
      )}
    </div>
  );
}
