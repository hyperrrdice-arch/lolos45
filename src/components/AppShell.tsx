"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { SwRegister } from "./SwRegister";
import { api } from "@/lib/api-client";

const NAV = [
  { href: "/", label: "Hari Ini", icon: "M3 11l9-8 9 8v9a2 2 0 0 1-2 2h-4v-7H9v7H5a2 2 0 0 1-2-2z" },
  { href: "/latihan", label: "Latihan", icon: "M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z" },
  { href: "/cat", label: "CAT", icon: "M12 8v4l3 2M12 21a9 9 0 1 1 0-18 9 9 0 0 1 0 18z" },
  { href: "/review", label: "Ulangi", icon: "M3 12a9 9 0 1 0 3-6.7M3 4v5h5" },
  { href: "/progres", label: "Progres", icon: "M4 20V10M10 20V4M16 20v-7M22 20H2" },
];

function Icon({ d }: { d: string }) {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={d} />
    </svg>
  );
}

export default function AppShell({ children, isAdmin }: { children: React.ReactNode; isAdmin?: boolean }) {
  const pathname = usePathname();
  const router = useRouter();
  async function logout() {
    await api("/auth/logout", { method: "POST" }).catch(() => undefined);
    router.push("/login");
  }
  return (
    <div className="min-h-screen md:flex">
      <SwRegister />
      <aside className="hidden md:flex md:w-60 md:flex-col md:border-r md:border-[#DDE3DD] md:bg-white md:p-4 md:sticky md:top-0 md:h-screen">
        <div className="px-2 py-3">
          <p className="text-xl font-extrabold tracking-tight">Lolos<span style={{ color: "var(--forest)" }}>45</span></p>
          <p className="text-xs" style={{ color: "var(--muted)" }}>SKD CPNS 2026 · KepmenPANRB 674/2026</p>
        </div>
        <nav className="mt-4 flex flex-col gap-1" aria-label="Navigasi utama">
          {NAV.map((n) => (
            <Link key={n.href} href={n.href} className="navlink" aria-current={pathname === n.href ? "page" : undefined}>
              <Icon d={n.icon} /> {n.label}
            </Link>
          ))}
          <Link href="/belajar" className="navlink" aria-current={pathname.startsWith("/belajar") ? "page" : undefined}>
            <Icon d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20V4H6.5A2.5 2.5 0 0 0 4 6.5z" /> Belajar
          </Link>
          <Link href="/tutor" className="navlink" aria-current={pathname === "/tutor" ? "page" : undefined}>
            <Icon d="M21 11.5a8.4 8.4 0 0 1-8.5 8.3 8.9 8.9 0 0 1-3.8-.8L3 20l1-5.4a8.3 8.3 0 0 1-1-4.1A8.4 8.4 0 0 1 11.5 2h1A8.4 8.4 0 0 1 21 11.5z" /> Tutor
          </Link>
          {isAdmin && (
            <Link href="/admin/bank-soal" className="navlink" aria-current={pathname.startsWith("/admin") ? "page" : undefined}>
              <Icon d="M12 3l8 4v5c0 5-3.5 7.5-8 9-4.5-1.5-8-4-8-9V7z" /> Bank Soal
            </Link>
          )}
        </nav>
        <div className="mt-auto flex flex-col gap-1">
          <Link href="/pengaturan" className="navlink">Pengaturan</Link>
          <button onClick={logout} className="navlink text-left">Keluar</button>
        </div>
      </aside>
      <main className="flex-1 px-4 pb-24 pt-4 md:px-8 md:pb-10 md:pt-6 max-w-3xl w-full mx-auto">{children}</main>
      <nav className="fixed bottom-0 left-0 right-0 z-20 flex justify-around border-t border-[#DDE3DD] bg-white py-2 md:hidden" aria-label="Navigasi bawah">
        {NAV.map((n) => (
          <Link key={n.href} href={n.href} className="flex flex-col items-center gap-0.5 text-[11px] font-semibold" style={{ color: pathname === n.href ? "var(--forest)" : "var(--muted)" }} aria-current={pathname === n.href ? "page" : undefined}>
            <Icon d={n.icon} /> {n.label}
          </Link>
        ))}
      </nav>
    </div>
  );
}
