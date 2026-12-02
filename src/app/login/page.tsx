"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { api, ApiError } from "@/lib/api-client";
import { Brand, Icon } from "@/components/Icon";

export default function LoginPage() {
  const router = useRouter();
  const [login, setLogin] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api("/auth/login", { method: "POST", body: JSON.stringify({ login, password }) });
      router.push("/");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Tidak dapat masuk. Coba lagi.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="grid min-h-dvh lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <section className="relative isolate hidden flex-col justify-between overflow-hidden bg-[var(--navy)] px-12 py-12 text-white lg:flex xl:px-16 2xl:px-20" aria-labelledby="login-intro">
        <div className="auth-art pointer-events-none absolute inset-0 -z-10" aria-hidden="true" />
        <div><Brand inverse /></div>
        <div className="my-16 max-w-[39rem]">
          <p className="mb-5 text-xs font-semibold tracking-[.16em] text-white/75 uppercase">SKD CPNS 2026</p>
          <p id="login-intro" className="max-w-[12ch] text-5xl leading-[1.02] font-extrabold tracking-[-.05em] xl:text-6xl">
            Rencana belajar 45 hari.
          </p>
          <p className="mt-6 max-w-[37ch] text-base leading-relaxed text-white/85">
            Ukur kemampuan awal, latih topik yang perlu diperkuat, dan lihat progres dari satu simulasi ke simulasi berikutnya.
          </p>
        </div>
        <dl className="grid max-w-[34rem] grid-cols-3 gap-4 border-t border-white/25 pt-6 xl:gap-8">
          <div className="flex flex-col">
            <dt className="order-2 mt-1 text-sm text-white/75">Topik belajar</dt>
            <dd className="tnum text-2xl font-bold sm:text-3xl">21</dd>
          </div>
          <div className="flex flex-col">
            <dt className="order-2 mt-1 text-sm text-white/75">Soal per CAT</dt>
            <dd className="tnum text-2xl font-bold sm:text-3xl">110</dd>
          </div>
          <div className="flex flex-col">
            <dt className="order-2 mt-1 text-sm text-white/75">Menit CAT standar</dt>
            <dd className="tnum text-2xl font-bold sm:text-3xl">100</dd>
          </div>
        </dl>
      </section>
      <section className="flex min-w-0 flex-col justify-center px-6 py-12 sm:px-12 lg:bg-[var(--surface)] xl:px-20" aria-labelledby="login-heading">
        <div className="mx-auto w-full max-w-[26rem]">
          <div className="mb-10 lg:hidden"><Brand /></div>
          <div className="icon-tile mb-5" aria-hidden="true"><Icon name="lock" /></div>
          <h1 id="login-heading" className="page-title">Masuk ke Lolos45</h1>
          <p className="page-subtitle">Akses rencana dan progres belajarmu.</p>
          <form onSubmit={submit} className="mt-8 space-y-5" aria-label="Formulir masuk">
            <div>
              <label className="block text-sm font-semibold" htmlFor="login">Nama pengguna</label>
              <input id="login" name="login" className="input mt-2" autoComplete="username" value={login} onChange={(e) => setLogin(e.target.value)} required />
            </div>
            <div>
              <label className="block text-sm font-semibold" htmlFor="password">Kata sandi</label>
              <input id="password" name="password" type="password" className="input mt-2" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
            </div>
            {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm font-medium text-[var(--danger)]">{error}</p>}
            <button type="submit" className="btn btn-primary min-h-11 w-full justify-center" disabled={busy}>
              {busy ? "Memeriksa…" : "Masuk"}
              {!busy && <span aria-hidden="true"><Icon name="arrow" /></span>}
            </button>
          </form>
          <p className="muted mt-6 border-t border-[var(--border)] pt-5 text-sm">
            Akun disiapkan oleh pengelola Lolos45.
          </p>
        </div>
      </section>
    </main>
  );
}
