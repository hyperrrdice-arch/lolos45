import { test, expect, type Page } from "@playwright/test";

// E2E SKB-09 (Brief Upgrade SKB): uji sistematis 360/390/1280 px, keyboard,
// status simpan & pemulihan error, dan label form pada alur SKB (+ pembanding
// SKD). Butuh fixture ter-seed di DB dev:
//   SKB_FIXTURE_SEED=1 npm run data:seed-skb-fixture && npm run data:seed-skb-umum
// Memakai akun admin KHUSUS (E2E_A11Y_LOGIN/E2E_A11Y_PASSWORD) agar status
// target/attempt tidak bertabrakan dengan spec lain yang berbagi akun default
// saat file-file E2E berjalan paralel. Buat sekali via npm run admin:create.
const LOGIN = process.env.E2E_A11Y_LOGIN || "a11y09";
const PASSWORD = process.env.E2E_A11Y_PASSWORD || "a11y09-lolos45";

async function login(page: Page) {
  await page.goto("/login");
  await page.getByLabel("Nama pengguna").fill(LOGIN);
  await page.getByLabel("Kata sandi").fill(PASSWORD);
  await page.getByRole("button", { name: "Masuk" }).click();
  await page.waitForURL(/\/(onboarding)?$/, { timeout: 15000 });
  // Akun segar mendarat di formulir rencana (/onboarding) — URL perantara "/"
  // dapat cocok lebih dulu sebelum layout mengalihkan ke /onboarding, jadi
  // keberadaan tombolnya yang menentukan, bukan URL saat ini. Mengirim
  // formulir membuat profil onboarded (URL sesaat tetap /onboarding);
  // akses aplikasi diverifikasi lewat halaman target SKB.
  const setupBtn = page.getByRole("button", { name: /Mulai hari ke-1/ });
  if (await setupBtn.isVisible().catch(() => false)) {
    await setupBtn.click();
    await page.goto("/skb/target");
    await expect(page.getByRole("radio", { name: /Profil Fixture/ }).first()).toBeVisible({ timeout: 15000 });
  }
}

async function setTargetFixtureA(page: Page) {
  await page.goto("/skb/target");
  await page.getByRole("radio", { name: /Profil Fixture Sintetis A/ }).check();
  await page.getByRole("button", { name: "Pakai profil ini" }).click();
  await page.waitForURL(/\/skb$/, { timeout: 15000 });
}

// Tidak ada overflow horizontal: lebar dokumen tidak melewati viewport dan
// tidak ada elemen yang menonjol keluar sisi kanan/kiri viewport.
async function expectNoOverflow(page: Page) {
  const m = await page.evaluate(() => {
    const iw = window.innerWidth;
    let offender = "";
    for (const el of document.querySelectorAll("body *")) {
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      if (r.right > iw + 1 || r.left < -1) {
        offender = `${el.tagName}.${String(el.className).slice(0, 50)} right=${Math.round(r.right)} iw=${iw}`;
        break;
      }
    }
    return { sw: document.documentElement.scrollWidth, iw, offender };
  });
  expect(m.offender, `elemen menonjol keluar viewport: ${m.offender}`).toBe("");
  expect(m.sw, `scrollWidth ${m.sw} > innerWidth ${m.iw}`).toBeLessThanOrEqual(m.iw + 1);
}

// Semua kontrol form punya label terasosiasi (aria-label, aria-labelledby,
// <label for>, atau dibungkus <label>).
async function expectAllLabeled(page: Page) {
  const unlabeled = await page.evaluate(() => {
    const out: string[] = [];
    document.querySelectorAll("input, select, textarea").forEach((el) => {
      if ((el as HTMLInputElement).type === "hidden") return;
      const ok = el.getAttribute("aria-label") || el.getAttribute("aria-labelledby")
        || ((el as HTMLInputElement).labels?.length ?? 0) > 0 || el.closest("label");
      if (!ok) out.push(`${el.tagName}:${(el as HTMLInputElement).type ?? ""}#${el.id || "-"}`);
    });
    return out;
  });
  expect(unlabeled, `kontrol tanpa label: ${unlabeled.join(", ")}`).toEqual([]);
}

async function tabUntil(page: Page, predicate: string, max = 60): Promise<boolean> {
  for (let i = 0; i < max; i++) {
    await page.keyboard.press("Tab");
    if (await page.evaluate(predicate)) return true;
  }
  return false;
}

const FOCUS_ON_TRACK_RADIO = `(() => { const el = document.activeElement; return !!el && el.tagName === "INPUT" && el.type === "radio" && el.name === "track"; })()`;
const FOCUS_ON_ANY_RADIO = `(() => { const el = document.activeElement; return !!el && el.tagName === "INPUT" && el.type === "radio"; })()`;

for (const vw of [360, 390, 1280]) {
  test(`SKB-09 viewport ${vw}px: alur SKB + admin + pembanding SKD tanpa overflow, semua kontrol berlabel`, async ({ page }) => {
    test.setTimeout(180_000);
    await page.setViewportSize({ width: vw, height: vw === 1280 ? 900 : 844 });
    page.on("dialog", (dialog) => void dialog.accept());
    await login(page);

    await expectNoOverflow(page); // Hari Ini (SKD)
    await expectAllLabeled(page);

    await setTargetFixtureA(page);
    await page.goto("/skb/target");
    await expectNoOverflow(page);
    await expectAllLabeled(page);

    await page.goto("/skb");
    await expectNoOverflow(page);
    await expectAllLabeled(page);
    // Keadaan kosong topik stok 0 tampil jelas di semua ukuran.
    await expect(page.getByText("Stok soal topik ini 0").first()).toBeVisible();

    const prosedur = page.locator("article", { hasText: "Prosedur Simulasi" }).first();
    await prosedur.getByRole("link", { name: "Baca materi" }).click();
    await page.waitForURL(/\/skb\/materi\//, { timeout: 15000 });
    await expectNoOverflow(page);

    await page.getByRole("button", { name: /Lanjut latihan/ }).click();
    await page.waitForURL(/\/skb\/latihan\//, { timeout: 20000 });
    await expect(page.getByText(/Soal 1\//)).toBeVisible({ timeout: 15000 });
    await expectNoOverflow(page);
    await expectAllLabeled(page);
    if (vw === 360) {
      // Regresi SKB-09: strip nomor navigator tidak lagi menumpuk satu kolom
      // sempit (sebelum perbaikan tinggi nav 528px pada 360px).
      const box = await page.locator('nav[aria-label="Navigasi soal"]').boundingBox();
      expect(box?.height ?? Infinity).toBeLessThan(260);
    }
    await page.getByRole("radio").first().click();
    await expect(page.getByText("Tersimpan", { exact: true })).toBeVisible({ timeout: 10000 });
    await page.getByRole("button", { name: "Kirim sekarang" }).click();
    await page.waitForURL(/\/skb\/hasil\//, { timeout: 20000 });
    await expectNoOverflow(page);

    await page.goto("/skb/progres");
    await expectNoOverflow(page);

    await page.goto("/admin/skb/bank-soal");
    await expect(page.getByRole("heading", { name: "Bank Soal SKB (Admin)" })).toBeVisible();
    await expectNoOverflow(page);
    await expectAllLabeled(page);

    await page.goto("/cat");
    await expectNoOverflow(page);
    await page.goto("/latihan");
    await page.getByRole("button", { name: "Latihan 10 soal" }).first().click();
    await page.waitForURL(/\/latihan\//, { timeout: 20000 });
    await expectNoOverflow(page);
    await expectAllLabeled(page);
  });
}

test("SKB-09 keyboard: pilih target SKB penuh via keyboard (Tab -> panah -> Tab -> Enter)", async ({ page }) => {
  test.setTimeout(120_000);
  await login(page);
  await page.goto("/skb/target");
  await page.waitForLoadState("networkidle").catch(() => undefined);
  expect(await tabUntil(page, FOCUS_ON_TRACK_RADIO, 40)).toBe(true);
  // Panah memindahkan pilihan grup radio native dan mengaktifkan tombol submit.
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Tab");
  const focus = await page.evaluate(() => {
    const el = document.activeElement as HTMLButtonElement | null;
    return { text: (el?.textContent ?? "").trim(), disabled: el?.disabled ?? true, outline: el ? getComputedStyle(el).outlineStyle : "" };
  });
  expect(focus.text).toContain("Pakai profil ini");
  expect(focus.disabled).toBe(false);
  expect(focus.outline).toBe("solid");
  await page.keyboard.press("Enter");
  await page.waitForURL(/\/skb$/, { timeout: 15000 });
});

test("SKB-09 keyboard: runner SKB — radio via panah tersimpan, submit via Enter", async ({ page }) => {
  test.setTimeout(120_000);
  page.on("dialog", (dialog) => void dialog.accept());
  await login(page);
  await setTargetFixtureA(page);
  const prosedur = page.locator("article", { hasText: "Prosedur Simulasi" }).first();
  await prosedur.getByRole("link", { name: "Baca materi" }).click();
  await page.waitForURL(/\/skb\/materi\//, { timeout: 15000 });
  await page.getByRole("button", { name: /Lanjut latihan/ }).click();
  await page.waitForURL(/\/skb\/latihan\//, { timeout: 20000 });
  await expect(page.getByText(/Soal 1\//)).toBeVisible({ timeout: 15000 });

  expect(await tabUntil(page, FOCUS_ON_ANY_RADIO, 60)).toBe(true);
  const outline = await page.evaluate(() => getComputedStyle(document.activeElement!).outlineStyle);
  expect(outline).toBe("solid");
  await page.keyboard.press("ArrowDown");
  await expect(page.getByText("Tersimpan", { exact: true })).toBeVisible({ timeout: 10000 });
  const checked = await page.evaluate(() => {
    const el = document.activeElement as HTMLInputElement;
    return { focusChecked: el.checked, groupChecked: !!document.querySelector(`input[name="${el.name}"]:checked`) };
  });
  expect(checked.groupChecked).toBe(true);

  const hitSubmit = await tabUntil(page, `(() => { const el = document.activeElement; return !!el && el.tagName === "BUTTON" && (el.textContent ?? "").includes("Kirim sekarang"); })()`, 80);
  expect(hitSubmit).toBe(true);
  await page.keyboard.press("Enter");
  await page.waitForURL(/\/skb\/hasil\//, { timeout: 20000 });
});

test("SKB-09 keyboard: runner SKD — opsi terjangkau Tab dan dipilih via Space", async ({ page }) => {
  test.setTimeout(120_000);
  await login(page);
  await page.goto("/latihan");
  await page.getByRole("button", { name: "Latihan 10 soal" }).first().click();
  await page.waitForURL(/\/latihan\//, { timeout: 20000 });
  // Bila sesi latihan bersama sedang menampilkan soal yang sudah diperiksa
  // (opsinya nonaktif), pindah ke soal berikutnya dulu.
  const soal2 = page.getByRole("button", { name: /^Soal 2/ }).first();
  if (await soal2.isVisible().catch(() => false)) await soal2.click();
  const hit = await tabUntil(page, `(() => { const el = document.activeElement; return !!el && el.getAttribute("role") === "radio" && !el.disabled; })()`, 60);
  expect(hit).toBe(true);
  const outline = await page.evaluate(() => getComputedStyle(document.activeElement!).outlineStyle);
  expect(outline).toBe("solid");
  await page.keyboard.press(" ");
  await expect.poll(async () => page.evaluate(() => document.activeElement?.getAttribute("aria-checked"))).toBe("true");
});

test("SKB-09 status: loading sesi tampil, gagal simpan -> Belum tersimpan -> Coba lagi -> Tersimpan", async ({ page }) => {
  test.setTimeout(180_000);
  page.on("dialog", (dialog) => void dialog.accept());
  await login(page);
  await setTargetFixtureA(page);

  // Loading: tunda GET attempt; indikator "Memuat sesi…" harus terlihat.
  await page.route("**/api/v1/skb/attempts/**", async (route) => {
    if (route.request().method() === "GET") await new Promise((res) => setTimeout(res, 3000));
    await route.continue();
  });
  const prosedur = page.locator("article", { hasText: "Prosedur Simulasi" }).first();
  await prosedur.getByRole("link", { name: "Baca materi" }).click();
  await page.waitForURL(/\/skb\/materi\//, { timeout: 15000 });
  await page.getByRole("button", { name: /Lanjut latihan/ }).click();
  await page.waitForURL(/\/skb\/latihan\//, { timeout: 20000 });
  await expect(page.getByText(/Memuat (sesi|soal)/).first()).toBeVisible({ timeout: 2500 });
  await page.unrouteAll({ behavior: "wait" });
  await expect(page.getByText(/Soal 1\//)).toBeVisible({ timeout: 15000 });
  // Akhiri sesi ini supaya tidak menumpuk sebagai sesi aktif.
  await page.getByRole("radio").first().click();
  await expect(page.getByText("Tersimpan", { exact: true })).toBeVisible({ timeout: 10000 });
  await page.getByRole("button", { name: "Kirim sekarang" }).click();
  await page.waitForURL(/\/skb\/hasil\//, { timeout: 20000 });

  // Gagal simpan (PUT diabort) -> status jujur + tombol pemulihan yang bekerja.
  await page.goto("/skb");
  let failPut = true;
  await page.route("**/api/v1/skb/attempts/*/items/*", async (route) => {
    if (route.request().method() === "PUT" && failPut) { await route.abort("failed"); return; }
    await route.continue();
  });
  const startBtn = page.getByRole("button", { name: /Latihan 10 soal|Mulai \d+ soal/ }).first();
  await startBtn.click();
  await page.waitForTimeout(1500);
  if (/\/skb$/.test(page.url())) await page.getByRole("button", { name: /Mulai \d+ soal/ }).first().click();
  await page.waitForURL(/\/skb\/latihan\//, { timeout: 20000 });
  await expect(page.getByText(/Soal 1\//)).toBeVisible({ timeout: 15000 });
  await page.getByRole("radio").nth(1).click();
  await expect(page.getByText("Belum tersimpan", { exact: true })).toBeVisible({ timeout: 10000 });
  failPut = false;
  await page.getByRole("button", { name: "Coba lagi" }).click();
  await expect(page.getByText("Tersimpan", { exact: true })).toBeVisible({ timeout: 10000 });
  await page.unrouteAll({ behavior: "wait" });
});
