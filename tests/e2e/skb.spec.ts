import { test, expect } from "@playwright/test";

// E2E SKB (Brief Upgrade SKB F1): pilih target fixture -> materi -> latihan ->
// hasil dengan pembahasan, plus keadaan kosong (target & stok topik 0).
// Butuh fixture ter-seed di DB dev: SKB_FIXTURE_SEED=1 npm run data:seed-skb-fixture
const LOGIN = process.env.E2E_LOGIN || "adminlolos";
const PASSWORD = process.env.E2E_PASSWORD || "lolos45-admin-2026";

test("alur SKB: target -> materi -> latihan -> hasil", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Nama pengguna").fill(LOGIN);
  await page.getByLabel("Kata sandi").fill(PASSWORD);
  await page.getByRole("button", { name: "Masuk" }).click();
  await page.waitForURL(/\/(onboarding)?$/, { timeout: 15000 });
  if (page.url().endsWith("/onboarding")) {
    await page.getByRole("button", { name: /Mulai hari ke-1/ }).click();
    await page.waitForURL(/\/$/, { timeout: 15000 });
  }

  // Eksplorasi SKB terbuka.
  await page.goto("/skb");
  await expect(page.getByRole("heading", { name: "Eksplorasi SKB" })).toBeVisible();

  // Pilih target: profil fixture sintetis A.
  await page.goto("/skb/target");
  await page.getByRole("radio", { name: /Profil Fixture Sintetis A/ }).check();
  await page.getByRole("button", { name: "Pakai profil ini" }).click();
  await page.waitForURL(/\/skb$/, { timeout: 15000 });
  await expect(page.getByText("Prosedur Simulasi", { exact: true }).first()).toBeVisible();

  // Keadaan kosong: topik tanpa stok menampilkan penjelasan + 0.
  await expect(page.getByText("Stok soal topik ini 0").first()).toBeVisible();

  // Materi topik prosedur.
  const prosedur = page.locator("article", { hasText: "Prosedur Simulasi" }).first();
  await prosedur.getByRole("link", { name: "Baca materi" }).click();
  await page.waitForURL(/\/skb\/materi\//, { timeout: 15000 });
  await expect(page.getByRole("heading", { name: /Prosedur Simulasi: Kapasitas Proses/ })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Kesalahan umum" })).toBeVisible();

  // Latihan dari materi -> jawab -> kirim -> hasil + pembahasan.
  page.on("dialog", (dialog) => void dialog.accept());
  await page.getByRole("button", { name: /Lanjut latihan/ }).click();
  await page.waitForURL(/\/skb\/latihan\//, { timeout: 20000 });
  await expect(page.getByText(/Soal 1\/10/)).toBeVisible();
  await page.getByRole("radio").first().click();
  await expect(page.getByText("Tersimpan", { exact: true })).toBeVisible({ timeout: 10000 });
  await page.getByRole("button", { name: "Kirim sekarang" }).click();
  await page.waitForURL(/\/skb\/hasil\//, { timeout: 20000 });
  await expect(page.getByText(/Skor latihan/)).toBeVisible();
  await expect(page.getByText(/Pembahasan:/).first()).toBeVisible();

  // Progres SKB.
  await page.goto("/skb/progres");
  await expect(page.getByRole("heading", { name: "Progres SKB" })).toBeVisible();
});
