"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api, ApiError } from "@/lib/api-client";

interface Progress { pool: Record<string, number> }

export default function CatHome() {
  const router = useRouter();
  const [pool, setPool] = useState<Record<string, number> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    api<{ coverage: Progress }>("/progress").then((r) => setPool(r.coverage.pool)).catch(() => setPool({}));
  }, []);

  const holdout = { TWK: pool?.["holdout:TWK"] ?? 0, TIU: pool?.["holdout:TIU"] ?? 0, TKP: pool?.["holdout:TKP"] ?? 0 };
  const learning = { TWK: pool?.["learning:TWK"] ?? 0, TIU: pool?.["learning:TIU"] ?? 0, TKP: pool?.["learning:TKP"] ?? 0 };
  const freshReady = holdout.TWK >= 30 && holdout.TIU >= 35 && holdout.TKP >= 45;
  const repeatReady = learning.TWK + holdout.TWK >= 30 && learning.TIU + holdout.TIU >= 35 && learning.TKP + holdout.TKP >= 45;

  async function start(mode: "cat" | "diagnostic", allowRepeatCat = false) {
    setBusy(mode + allowRepeatCat);
    setError(null);
    try {
      const res = await api<{ attemptId: string }>("/attempts", {
        method: "POST",
        body: JSON.stringify({ mode, allowRepeatCat, requestId: `cat-${Date.now()}` }),
      });
      router.push(mode === "cat" ? `/cat/${res.attemptId}` : `/latihan/${res.attemptId}`);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Gagal memulai");
      setBusy(null);
    }
  }

  return (
    <div>
      <h1 className="text-2xl font-extrabold">Simulasi CAT</h1>
      <p className="text-sm" style={{ color: "var(--muted)" }}>
        Format resmi KepmenPANRB 674/2026: 110 soal (TWK 30 · TIU 35 · TKP 45), 100 menit, tanpa jeda. Selama CAT berlangsung tidak ada kunci, pembahasan, petunjuk, atau tutor. Timer memakai tenggat server.
      </p>
      {error && <p role="alert" className="card mt-4 p-4 text-sm font-medium" style={{ color: "var(--danger)" }}>{error}</p>}

      <section className="card mt-4 p-4" aria-label="Ketersediaan bank soal">
        <h2 className="font-bold">Bank soal segar (holdout, belum pernah kamu lihat)</h2>
        <p className="tnum mt-1 text-sm">TWK {holdout.TWK}/30 · TIU {holdout.TIU}/35 · TKP {holdout.TKP}/45</p>
        {freshReady ? (
          <button className="btn btn-primary mt-3" disabled={!!busy} onClick={() => start("cat")}>{busy ? "Menyiapkan…" : "Mulai CAT standar (segar)"}</button>
        ) : (
          <p className="mt-2 text-sm" style={{ color: "var(--amber)" }}>
            CAT standar belum bisa dijalankan: bank segar kurang {Math.max(0, 30 - holdout.TWK)} TWK, {Math.max(0, 35 - holdout.TIU)} TIU, {Math.max(0, 45 - holdout.TKP)} TKP. Kekurangan ini tidak ditambal dengan soal yang sudah pernah tampil.
          </p>
        )}
      </section>

      <section className="card mt-4 p-4" aria-label="Diagnostik dan pengulangan">
        <h2 className="font-bold">Diagnostik / CAT pengulangan</h2>
        <p className="mt-1 text-sm" style={{ color: "var(--muted)" }}>
          Memakai bank belajar (total tersedia TWK {learning.TWK} · TIU {learning.TIU} · TKP {learning.TKP}). Hasilnya ditandai pengulangan/nonstandar dan <strong>tidak</strong> dihitung sebagai bukti kesiapan segar.
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <button className="btn btn-ghost" disabled={!!busy || !repeatReady} onClick={() => start("diagnostic")}>Diagnostik 110 soal</button>
          <button className="btn btn-ghost" disabled={!!busy || !repeatReady} onClick={() => start("cat", true)}>CAT pengulangan 110 soal</button>
        </div>
        {!repeatReady && <p className="mt-2 text-sm" style={{ color: "var(--amber)" }}>Bank belajar juga belum mencapai 110 soal dengan komposisi resmi.</p>}
      </section>
    </div>
  );
}
