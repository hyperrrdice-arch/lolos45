import { test, expect } from "@playwright/test";

// E2E admin SKB (Brief Upgrade SKB F2): impor -> preview -> commit -> review
// -> approve, lalu soal terbukti masuk stok latihan track SKB Umum.
// Butuh di DB dev: admin (adminlolos), fixture SKB, dan track umum ter-seed:
//   SKB_FIXTURE_SEED=1 npm run data:seed-skb-fixture && npm run data:seed-skb-umum
const LOGIN = process.env.E2E_LOGIN || "adminlolos";
const PASSWORD = process.env.E2E_PASSWORD || "lolos45-admin-2026";

test("alur admin SKB: impor -> review -> approve -> stok latihan track umum naik", async ({ page }) => {
  const uniq = `${Date.now()}`;
  const question = {
    schemaVersion: "skb-question.v1",
    id: `e2e-umum-${uniq}`,
    revision: 1,
    familyId: `e2e-fam-umum-${uniq}`,
    trackRevisionId: "skb-umum-1",
    topicId: "umum-topic-berakhlak",
    indicatorId: "umum-ind-berakhlak",
    kind: "single_choice",
    stem: `Soal unggahan E2E ${uniq}: nilai dasar ASN yang berarti terus belajar dan mengembangkan kapabilitas adalah…`,
    options: [
      { id: "a", text: "Kompeten" }, { id: "b", text: "Loyal" }, { id: "c", text: "Harmonis" },
      { id: "d", text: "Adaptif" }, { id: "e", text: "Akuntabel" },
    ],
    answerOptionId: "a",
    optionOrder: "shuffle",
    rationales: {
      a: "Kompeten berarti terus belajar dan mengembangkan kapabilitas.",
      b: "Loyal berarti berdedikasi dan mengutamakan kepentingan bangsa dan negara.",
      c: "Harmonis berarti saling peduli dan menghargai perbedaan.",
      d: "Adaptif berarti terus berinovasi dan antusias menghadapi perubahan.",
      e: "Akuntabel berarti bertanggung jawab atas kepercayaan yang diberikan.",
    },
    explanation: "Penjabaran nilai dasar ASN pada UU 20/2023 Pasal 4.",
    difficulty: "easy",
    sourceRefs: [{ id: "uu-20-2023-asn", locator: "Pasal 4 ayat (2)" }],
    origin: "original",
  };

  await page.goto("/login");
  await page.getByLabel("Nama pengguna").fill(LOGIN);
  await page.getByLabel("Kata sandi").fill(PASSWORD);
  await page.getByRole("button", { name: "Masuk" }).click();
  await page.waitForURL(/\/(onboarding)?$/, { timeout: 15000 });
  if (page.url().endsWith("/onboarding")) {
    await page.getByRole("button", { name: /Mulai hari ke-1/ }).click();
    await page.waitForURL(/\/$/, { timeout: 15000 });
  }

  // Tetapkan target track umum, baca stok awal topik BerAKHLAK.
  await page.goto("/skb/target");
  await page.getByRole("radio", { name: /SKB Umum/ }).check();
  await page.getByRole("button", { name: "Pakai profil ini" }).click();
  await page.waitForURL(/\/skb$/, { timeout: 15000 });
  const topicCard = page.locator("article", { hasText: "Nilai Dasar ASN BerAKHLAK" }).first();
  await expect(topicCard).toBeVisible();
  const beforeText = await topicCard.innerText();
  const beforeMatch = beforeText.match(/(\d+) soal latihan/);
  expect(beforeMatch).toBeTruthy();
  const before = Number(beforeMatch![1]);
  // Track pengayaan: tidak ada tombol simulasi resmi.
  await expect(page.getByText("Track ini tidak memiliki simulasi resmi — format CAT-nya tidak terverifikasi untuk jabatan tertentu.")).toBeVisible();

  // Panel admin: registry memuat sumber resmi; unggah berkas -> preview.
  await page.goto("/admin/skb/bank-soal");
  await expect(page.getByRole("heading", { name: "Bank Soal SKB (Admin)" })).toBeVisible();
  await expect(page.getByText("uu-20-2023-asn")).toBeVisible();
  await page.locator('input[type="file"]').setInputFiles({
    name: "e2e-umum.jsonl",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(question) + "\n", "utf8"),
  });
  await expect(page.getByText(/diterima 1/)).toBeVisible({ timeout: 15000 });
  await page.getByRole("button", { name: /Commit 1 soal diterima/ }).click();
  await expect(page.getByText(/Impor selesai: 1 soal masuk sebagai needs_review/)).toBeVisible({ timeout: 15000 });

  // Antrean review: setujui soal yang baru diimpor.
  const card = page.locator("li.card", { hasText: `Soal unggahan E2E ${uniq}` }).first();
  await expect(card).toBeVisible({ timeout: 15000 });
  await card.getByRole("button", { name: "Setujui" }).click();
  await expect(page.getByText(new RegExp(`Soal e2e-umum-${uniq}: approved`))).toBeVisible({ timeout: 15000 });

  // Bukti tayang: stok latihan topik bertambah di halaman SKB. Proyek mobile
  // & desktop berbagi DB yang sama dan dapat berjalan bersamaan, jadi yang
  // dibuktikan adalah kenaikan stok (>= before+1), bukan angka eksak —
  // penghitungan eksak dibuktikan uji integrasi.
  await page.goto("/skb");
  const afterCard = page.locator("article", { hasText: "Nilai Dasar ASN BerAKHLAK" }).first();
  await expect
    .poll(
      async () => {
        const text = await afterCard.innerText();
        return Number(text.match(/(\d+) soal latihan/)![1]);
      },
      { timeout: 15000 },
    )
    .toBeGreaterThanOrEqual(before + 1);
});
