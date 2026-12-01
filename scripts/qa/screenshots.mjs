import { chromium, devices } from "playwright-core";
import fs from "node:fs";

// Mengambil screenshot aplikasi asli untuk handoff (PRD §14):
// Today, latihan, CAT (halaman + runner), hasil, review mobile.
const BASE = "http://localhost:3000";
const OUT = "docs/screenshots";
fs.mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({ args: ["--no-sandbox"] });

async function login(page) {
  await page.goto(`${BASE}/login`);
  await page.getByLabel("Nama pengguna").fill(process.env.E2E_LOGIN || "adminlolos");
  await page.getByLabel("Kata sandi").fill(process.env.E2E_PASSWORD || "lolos45-admin-2026");
  await page.getByRole("button", { name: "Masuk" }).click();
  await page.waitForURL(/\/(onboarding)?$/, { timeout: 15000 });
  if (page.url().endsWith("/onboarding")) {
    await page.getByRole("button", { name: /Mulai hari ke-1/ }).click();
    await page.waitForURL(/\/$/, { timeout: 15000 });
  }
}

// Desktop
{
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await ctx.newPage();
  await login(page);
  await page.goto(`${BASE}/`);
  await page.getByRole("heading", { name: /Hari ke-/ }).waitFor();
  await page.screenshot({ path: `${OUT}/today-desktop.png` });

  await page.goto(`${BASE}/latihan`);
  await page.getByRole("button", { name: "Latihan 10 soal" }).first().click();
  await page.waitForURL(/\/latihan\//, { timeout: 20000 });
  await page.getByRole("radio").first().waitFor();
  await page.screenshot({ path: `${OUT}/practice-desktop.png` });

  await page.goto(`${BASE}/cat`);
  await page.getByRole("heading", { name: "Simulasi CAT" }).waitFor();
  await page.screenshot({ path: `${OUT}/cat-desktop.png` });

  // CAT segar kedua tidak bisa disusun untuk akun dev ini (sisa holdout TIU
  // belum terekspos tinggal 30/35) — perilaku defisit yang jujur. Runner CAT
  // difoto dari attempt CAT segar pertama yang sudah terkirim (mode telaah).
  const Database = (await import("better-sqlite3")).default;
  const db = new Database("data/lolos45.sqlite", { readonly: true });
  const row = db.prepare("SELECT id FROM attempts WHERE mode='cat' AND status='submitted' ORDER BY started_at DESC LIMIT 1").get();
  db.close();
  if (!row) throw new Error("Tidak ada attempt CAT terkirim untuk difoto");
  await page.goto(`${BASE}/cat/${row.id}`);
  await page.getByText(/Soal 1\/110/).waitFor({ timeout: 20000 });
  await page.screenshot({ path: `${OUT}/cat-runner-desktop.png` });
  await page.goto(`${BASE}/hasil/${row.id}`);
  await page.getByText(/Total skor latihan/).waitFor();
  await page.screenshot({ path: `${OUT}/result-desktop.png` });
  await ctx.close();
}

// Mobile
{
  const ctx = await browser.newContext({ ...devices["Pixel 7"] });
  const page = await ctx.newPage();
  await login(page);
  await page.goto(`${BASE}/`);
  await page.getByRole("heading", { name: /Hari ke-/ }).waitFor();
  await page.screenshot({ path: `${OUT}/today-mobile.png` });
  await page.goto(`${BASE}/review`);
  await page.getByRole("heading", { name: /Ulangi/ }).waitFor();
  await page.screenshot({ path: `${OUT}/review-mobile.png` });
  await ctx.close();
}

await browser.close();
console.log("SCREENSHOTS_DONE", fs.readdirSync(OUT).join(", "));
