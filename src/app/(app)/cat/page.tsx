"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/Icon";
import { api, ApiError } from "@/lib/api-client";

interface FreshCat {
  families: Record<string, number>;
  packages: number;
  deficit: Record<string, number>;
  canStart: boolean;
}

interface Coverage {
  pool: Record<string, number>;
  freshCat?: FreshCat;
}

const SECTIONS = [
  { id: "TWK", count: 30 },
  { id: "TIU", count: 35 },
  { id: "TKP", count: 45 },
] as const;

export default function CatHome() {
  const router = useRouter();
  const [pool, setPool] = useState<Record<string, number> | null>(null);
  const [freshCat, setFreshCat] = useState<FreshCat | null>(null);
  const [poolError, setPoolError] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    api<{ coverage: Coverage }>("/progress")
      .then(({ coverage }) => {
        setPool(coverage.pool);
        setFreshCat(coverage.freshCat ?? null);
      })
      .catch(() => setPoolError(true));
  }, []);

  // Stok segar dihitung per akun (famili yang belum pernah kamu lihat) —
  // angka yang sama dengan yang dipakai server saat CAT dibuat.
  const sections = SECTIONS.map(({ id, count }) => ({
    id,
    count,
    holdout: freshCat ? (freshCat.families[id] ?? 0) : (pool?.["holdout:" + id] ?? 0),
    learning: pool?.["learning:" + id] ?? 0,
  }));
  const freshReady = freshCat ? freshCat.canStart : sections.every(({ holdout, count }) => holdout >= count);
  const diagnosticReady = sections.every(({ learning, count }) => learning >= count);
  const repeatReady = sections.every(({ holdout, learning, count }) => holdout + learning >= count);

  async function start(mode: "cat" | "diagnostic", allowRepeatCat = false) {
    setBusy(mode === "diagnostic" ? mode : allowRepeatCat ? "repeat" : "fresh");
    setError(null);
    try {
      const result = await api<{ attemptId: string }>("/attempts", {
        method: "POST",
        body: JSON.stringify({ mode, allowRepeatCat, requestId: "cat-" + Date.now() }),
      });
      router.push((mode === "cat" ? "/cat/" : "/latihan/") + result.attemptId);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Gagal memulai");
      setBusy(null);
    }
  }

  return (
    <div>
      <header className="mb-6">
        <p className="page-eyebrow">Simulasi SKD</p>
        <h1 className="page-title">Simulasi CAT</h1>
        <p className="page-subtitle">Latih strategi waktu dan ukur hasil di tiga seksi SKD.</p>
      </header>

      {error && (
        <p role="alert" className="card mb-4 px-4 py-3 text-sm font-semibold text-[var(--danger)]">
          {error}
        </p>
      )}

      <section aria-labelledby="cat-standard" className="overflow-hidden rounded-3xl bg-[var(--navy)] p-5 text-white sm:p-7">
        <div className="grid items-start gap-5 sm:grid-cols-[minmax(0,1fr)_auto] sm:gap-8">
          <div>
            <div className="mb-3 inline-flex items-center gap-2 text-sm font-semibold text-[#bde2d6]">
              <Icon name="shield" />
              <span>KepmenPANRB 674/2026</span>
            </div>
            <h2 id="cat-standard" className="text-2xl font-bold sm:text-3xl">CAT standar</h2>
            <p className="mt-2 max-w-xl text-sm leading-relaxed text-[#d3e0e3]">
              Simulasi penuh dengan tenggat server. Pembahasan tersedia setelah sesi berakhir.
            </p>
          </div>
          <dl className="grid grid-cols-2 gap-2 sm:w-56">
            <div className="rounded-2xl border border-white/20 bg-white/10 p-3">
              <dd className="tnum text-2xl font-bold">110</dd>
              <dt className="text-xs text-[#d3e0e3]">soal</dt>
            </div>
            <div className="rounded-2xl border border-white/20 bg-white/10 p-3">
              <dd className="tnum text-2xl font-bold">100</dd>
              <dt className="text-xs text-[#d3e0e3]">menit</dt>
            </div>
          </dl>
        </div>
      </section>

      <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <section className="card p-5" aria-labelledby="cat-pool">
          <div className="flex items-center gap-3">
            <span className="icon-tile"><Icon name="target" /></span>
            <div>
              <h2 id="cat-pool" className="font-bold">Bank soal segar</h2>
              <p className="muted text-sm">Stok bank per seksi untuk format 30 · 35 · 45.</p>
            </div>
          </div>
          {poolError ? (
            <p role="status" className="mt-4 text-sm text-[var(--danger)]">Stok bank gagal dimuat. Muat ulang halaman untuk mencoba lagi.</p>
          ) : pool === null ? (
            <p role="status" className="muted mt-4 text-sm">Memuat stok bank soal…</p>
          ) : (
            <>
              <div className="mt-5 grid grid-cols-3 gap-2">
                {sections.map(({ id, holdout, count }) => (
                  <div key={id} className="min-w-0 rounded-xl border border-[var(--border)] bg-[var(--tint)] p-3">
                    <p className="muted text-xs font-bold">{id}</p>
                    <p className="tnum mt-1 text-base font-bold sm:text-lg">{holdout}<span className="muted text-xs font-medium">/{count}</span></p>
                  </div>
                ))}
              </div>
              {freshReady ? (
                <div className="mt-4">
                  <button className="btn btn-primary" disabled={!!busy} onClick={() => start("cat")}>
                    {busy === "fresh" ? "Menyiapkan…" : "Mulai CAT standar (segar)"}
                    <Icon name="arrow" />
                  </button>
                  <p className="muted mt-2 text-xs">
                    {freshCat && freshCat.packages > 0
                      ? `${freshCat.packages} paket CAT segar utuh tersedia untuk akunmu.`
                      : "App memeriksa soal yang masih segar untuk akunmu saat mulai."}
                  </p>
                </div>
              ) : (
                <p className="mt-4 text-sm text-[var(--amber)]">
                  Kekurangan untuk satu CAT standar: {sections.filter(({ holdout, count }) => holdout < count).map(({ id, holdout, count }) => (count - holdout) + " " + id).join(" · ")}.
                </p>
              )}
            </>
          )}
        </section>

        <section className="card p-5" aria-labelledby="cat-other">
          <div className="flex items-center gap-3">
            <span className="icon-tile"><Icon name="rotate" /></span>
            <div>
              <h2 id="cat-other" className="font-bold">Diagnostik / CAT pengulangan</h2>
              <p className="muted text-sm">Ukur titik awal atau latih strategi lagi.</p>
            </div>
          </div>
          <p className="muted mt-4 text-sm leading-relaxed">
            Progres menyimpan hasil kedua sesi ini terpisah dari catatan bukti kesiapan CAT segar.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <button className="btn btn-ghost" disabled={!!busy || !diagnosticReady} onClick={() => start("diagnostic")}>
              {busy === "diagnostic" ? "Menyiapkan…" : "Diagnostik 110 soal"}
            </button>
            <button className="btn btn-ghost" disabled={!!busy || !repeatReady} onClick={() => start("cat", true)}>
              {busy === "repeat" ? "Menyiapkan…" : "CAT pengulangan 110 soal"}
            </button>
          </div>
          {pool && !diagnosticReady && (
            <p className="mt-3 text-sm text-[var(--amber)]">Bank belajar belum mencapai komposisi lengkap untuk diagnostik 110 soal.</p>
          )}
        </section>
      </div>
    </div>
  );
}
