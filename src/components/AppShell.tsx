"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useRef } from "react";
import { api } from "@/lib/api-client";
import { Brand, Icon, type IconName } from "./Icon";
import { SwRegister } from "./SwRegister";

type NavItem = { href: string; label: string; icon: IconName };

const PRIMARY: NavItem[] = [
  { href: "/", label: "Hari Ini", icon: "home" },
  { href: "/latihan", label: "Latihan", icon: "pencil" },
  { href: "/cat", label: "CAT", icon: "timer" },
  { href: "/review", label: "Ulangi", icon: "rotate" },
  { href: "/progres", label: "Progres", icon: "chart" },
];

const LIBRARY: NavItem[] = [
  { href: "/belajar", label: "Materi Belajar", icon: "book" },
  { href: "/skb", label: "SKB", icon: "target" },
  { href: "/tutor", label: "Tutor", icon: "message" },
];

const BANK: NavItem = { href: "/admin/bank-soal", label: "Bank Soal", icon: "shield" };
const SETTINGS: NavItem = { href: "/pengaturan", label: "Pengaturan", icon: "settings" };

function isCurrent(pathname: string, href: string) {
  return pathname === href || (href !== "/" && pathname.startsWith(href + "/"));
}

export default function AppShell({ children, isAdmin }: { children: React.ReactNode; isAdmin?: boolean }) {
  const pathname = usePathname();
  const router = useRouter();
  const menu = useRef<HTMLDetailsElement>(null);
  const library = isAdmin ? [...LIBRARY, BANK] : LIBRARY;
  const title = [...PRIMARY, ...library, SETTINGS].find((item) => isCurrent(pathname, item.href))?.label
    ?? (pathname.startsWith("/hasil/") ? "Hasil Sesi" : "Ruang Belajar");

  function closeMenu() {
    if (menu.current) menu.current.open = false;
  }

  async function logout() {
    await api("/auth/logout", { method: "POST" }).catch(() => undefined);
    router.push("/login");
  }

  function navLink(item: NavItem, className = "navlink", onClick?: () => void) {
    return (
      <Link
        key={item.href}
        href={item.href}
        className={className}
        aria-current={isCurrent(pathname, item.href) ? "page" : undefined}
        onClick={onClick}
      >
        <Icon name={item.icon} />
        <span>{item.label}</span>
      </Link>
    );
  }

  return (
    <div className="app-layout">
      <SwRegister />
      <a className="skip-link" href="#konten-utama">Lewati ke konten</a>
      <aside className="app-sidebar" aria-label="Ruang belajar">
        <div className="sidebar-brand"><Brand /></div>
        <nav className="sidebar-nav" aria-label="Navigasi utama">
          <div className="sidebar-group">
            <p className="sidebar-label">Ruang belajar</p>
            {PRIMARY.map((item) => navLink(item))}
          </div>
          <div className="sidebar-group">
            <p className="sidebar-label">Sumber belajar</p>
            {library.map((item) => navLink(item))}
          </div>
        </nav>
        <div className="sidebar-footer">
          {navLink(SETTINGS)}
          <button type="button" onClick={logout} className="navlink">
            <Icon name="logout" /> Keluar
          </button>
        </div>
      </aside>
      <div className="app-workspace">
        <header className="app-header">
          <div className="app-header-inner">
            <div className="mobile-brand"><Brand /></div>
            <div className="app-breadcrumb">
              <span>Ruang belajar</span>
              <Icon name="chevron" />
              <span className="app-current">{title}</span>
            </div>
            <span className="app-context">SKD CPNS 2026</span>
            <details className="app-menu" ref={menu}>
              <summary aria-label="Menu tambahan"><Icon name="menu" /></summary>
              <nav className="app-menu-items" aria-label="Navigasi tambahan">
                {library.map((item) => navLink(item, "navlink", closeMenu))}
                {navLink(SETTINGS, "navlink", closeMenu)}
                <button type="button" className="navlink" onClick={logout}>
                  <Icon name="logout" /> Keluar
                </button>
              </nav>
            </details>
          </div>
        </header>
        <main id="konten-utama" tabIndex={-1} className="app-main">{children}</main>
      </div>
      <nav className="mobile-nav" aria-label="Navigasi bawah">
        {PRIMARY.map((item) => navLink(item, "mobile-link"))}
      </nav>
    </div>
  );
}
