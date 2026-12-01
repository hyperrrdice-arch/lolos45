"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { api, ApiError } from "@/lib/api-client";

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
    <main className="mx-auto flex min-h-screen w-full max-w-md flex-col justify-center px-5 py-10">
      <h1 className="text-3xl font-extrabold tracking-tight">Lolos<span style={{ color: "var(--forest)" }}>45</span></h1>
      <p className="mt-1 text-sm" style={{ color: "var(--muted)" }}>Belajar SKD CPNS 2026 dengan soal terverifikasi dan rencana adaptif 45 hari.</p>
      <form onSubmit={submit} className="card mt-8 p-5" aria-label="Formulir masuk">
        <label className="block text-sm font-semibold" htmlFor="login">Nama pengguna</label>
        <input id="login" className="input mt-1" autoComplete="username" value={login} onChange={(e) => setLogin(e.target.value)} required />
        <label className="block text-sm font-semibold mt-4" htmlFor="password">Kata sandi</label>
        <input id="password" type="password" className="input mt-1" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
        {error && <p role="alert" className="mt-3 text-sm font-medium" style={{ color: "var(--danger)" }}>{error}</p>}
        <button className="btn btn-primary mt-5 w-full justify-center" disabled={busy}>{busy ? "Memeriksa…" : "Masuk"}</button>
        <p className="mt-3 text-xs" style={{ color: "var(--muted)" }}>Akun dibuat oleh pemilik lewat CLI admin. Tidak ada pendaftaran publik.</p>
      </form>
    </main>
  );
}
