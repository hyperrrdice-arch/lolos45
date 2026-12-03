import { chromium, devices } from "playwright-core";
import fs from "node:fs";

// Screenshot halaman SKB (Brief Upgrade SKB F1) mengikuti pola screenshots.mjs.
// Butuh server lokal jalan + fixture ter-seed di DB dev.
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

// Desktop: eksplorasi SKB dengan target fixture A aktif.
{
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await ctx.newPage();
  await login(page);
  await page.goto(`${BASE}/skb`);
  await page.getByRole("heading", { name: "Eksplorasi SKB" }).waitFor();
  await page.getByText("Prosedur Simulasi", { exact: true }).first().waitFor();
  await page.screenshot({ path: `${OUT}/skb-eksplorasi-desktop.png` });
  await page.goto(`${BASE}/skb/materi/prosedur-simulasi`);
  await page.getByRole("heading", { name: /Prosedur Simulasi: Kapasitas Proses/ }).waitFor();
  await page.screenshot({ path: `${OUT}/skb-materi-desktop.png` });
  await ctx.close();
}

// Mobile: runner latihan SKB.
{
  const ctx = await browser.newContext({ ...devices["Pixel 7"] });
  const page = await ctx.newPage();
  await login(page);
  await page.goto(`${BASE}/skb`);
  const prosedur = page.locator("article", { hasText: "Prosedur Simulasi" }).first();
  await prosedur.getByRole("button", { name: "Latihan 10 soal" }).click();
  await page.waitForURL(/\/skb\/latihan\//, { timeout: 20000 });
  await page.getByText(/Soal 1\/10/).waitFor();
  await page.screenshot({ path: `${OUT}/skb-latihan-mobile.png` });
  await ctx.close();
}

await browser.close();
console.log("screenshots done");
