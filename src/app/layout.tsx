import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Lolos45 — Belajar SKD CPNS 2026",
  description: "Aplikasi belajar pribadi SKD CPNS 2026: 45 hari menuju ambang batas, dengan bank soal terverifikasi.",
  manifest: "/manifest.webmanifest",
};

export const viewport: Viewport = { themeColor: "#142b33", width: "device-width", initialScale: 1, viewportFit: "cover" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id">
      <body>{children}</body>
    </html>
  );
}
