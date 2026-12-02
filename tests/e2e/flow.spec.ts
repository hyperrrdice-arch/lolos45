import { test, expect } from "@playwright/test";

// E2E minimum (PRD §12): login -> onboarding -> diagnostik -> jawab -> hasil -> hari ini ->
// pelajaran -> latihan -> periksa -> review -> tutor (fallback lokal) -> admin bank soal.
// Memakai akun uji dari environment: E2E_LOGIN / E2E_PASSWORD (dibuat via npm run admin:create).
const LOGIN = process.env.E2E_LOGIN || "adminlolos";
const PASSWORD = process.env.E2E_PASSWORD || "lolos45-admin-2026";

test("alur belajar inti", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Nama pengguna").fill(LOGIN);
  await page.getByLabel("Kata sandi").fill(PASSWORD);
  await page.getByRole("button", { name: "Masuk" }).click();
  // Onboarding atau langsung Hari Ini.
  await page.waitForURL(/\/(onboarding)?$/, { timeout: 15000 });
  if (page.url().endsWith("/onboarding")) {
    await page.getByRole("button", { name: /Mulai hari ke-1/ }).click();
    await page.waitForURL(/\/$/, { timeout: 15000 });
  }
  await expect(page.getByRole("heading", { name: /Hari ke-/ })).toBeVisible();

  // Diagnostik dari halaman CAT.
  await page.goto("/cat");
  await expect(page.getByRole("heading", { name: "Simulasi CAT" })).toBeVisible();
  await page.getByRole("button", { name: /Diagnostik 110 soal/ }).click();
  await page.waitForURL(/\/latihan\//, { timeout: 20000 });
  await expect(page.getByText(/Soal 1\/110/)).toBeVisible();
  // Jawab soal pertama lalu kirim. Sejak Brief v1.1 F2, submit manual meminta
  // konfirmasi berisi jumlah soal kosong — dialog-nya diterima di sini.
  page.on("dialog", (dialog) => void dialog.accept());
  await page.getByRole("radio").first().click();
  await page.getByRole("button", { name: "Kirim sekarang" }).click();
  await page.waitForURL(/\/hasil\//, { timeout: 20000 });
  await expect(page.getByText(/Total skor latihan/)).toBeVisible();

  // Pelajaran.
  await page.goto("/belajar/twk.konsensus");
  await expect(page.getByRole("heading", { name: /Empat konsensus/ })).toBeVisible();

  // Latihan + periksa jawaban -> pembahasan tampil.
  await page.goto("/latihan");
  await page.getByRole("button", { name: "Latihan 10 soal" }).first().click();
  await page.waitForURL(/\/latihan\//, { timeout: 20000 });
  await page.getByRole("radio").first().click();
  await page.getByRole("button", { name: "Periksa jawaban" }).click();
  await expect(page.getByText(/Pembahasan terverifikasi/)).toBeVisible({ timeout: 10000 });

  // Review.
  await page.goto("/review");
  await expect(page.getByRole("heading", { name: /Ulangi/ })).toBeVisible();

  // Tutor fallback lokal tetap menjawab.
  await page.goto("/tutor");
  await page.getByPlaceholder("Tulis pertanyaanmu…").fill("Jelaskan aturan ambang batas SKD 2026");
  await page.getByRole("button", { name: "Kirim" }).click();
  await expect(page.getByText("Pembahasan terverifikasi", { exact: true })).toBeVisible({ timeout: 15000 });

  // Admin bank soal.
  await page.goto("/admin/bank-soal");
  await expect(page.getByRole("heading", { name: /Bank Soal/ })).toBeVisible();
});
