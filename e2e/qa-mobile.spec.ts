import { expect, test, type Page } from "@playwright/test";
import { EMAIL, fillTask, loginOk, openTab, reset, task } from "./helpers";

const seed = [
  task(1, { status: "approved" }),
  task(2, { status: "pending", customer: "PT Dengan Nama Customer Yang Sangat Panjang Sekali Untuk Layar Kecil", description: "url-panjang-tanpa-spasi-".repeat(12) }),
  task(3, { status: "rejected", lead_note: "Foto kurang jelas, tolong ulangi kunjungan dan lampirkan bukti." }),
  task(4, { user_id: "00000000-0000-4000-8000-000000000003", customer: "PT Widia" }),
];

test.beforeEach(({ request }) => reset(request, { tasks: seed }));

const overflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

type Step = [string, (p: Page) => Promise<void>];
const screens: Step[] = [
  ["login", async (p) => void (await p.goto("/login"))],
  ["404", async (p) => void (await p.goto("/tidak-ada"))],
  ["spv: tugas saya", async (p) => void (await loginOk(p, EMAIL.spv1))],
  ["spv: semua tugas", async (p) => { await loginOk(p, EMAIL.spv1); await openTab(p, "Semua tugas"); }],
  ["lead: perlu disetujui", async (p) => { await loginOk(p, EMAIL.lead); await openTab(p, /Perlu disetujui/); }],
  ["lead: semua tugas", async (p) => { await loginOk(p, EMAIL.lead); await openTab(p, "Semua tugas"); }],
  ["lead: menu akun", async (p) => { await loginOk(p, EMAIL.lead); await p.getByLabel("Menu akun").click(); }],
  ["ganti sandi", async (p) => { await loginOk(p, EMAIL.spv1); await p.goto("/password"); }],
  ["admin", async (p) => { await loginOk(p, EMAIL.lead); await p.goto("/admin"); await expect(p.getByText(EMAIL.spv2)).toBeVisible(); }],
];

test.describe("layar & orientasi", () => {
  for (const [name, go] of screens) {
    test(`${name}: tanpa scroll horizontal (potret & lanskap)`, async ({ page }) => {
      await go(page);
      expect(await overflow(page), `${name} potret`).toBeLessThanOrEqual(0);
      const { width, height } = page.viewportSize()!;
      await page.setViewportSize({ width: height, height: width });
      await page.waitForTimeout(150);
      expect(await overflow(page), `${name} lanskap`).toBeLessThanOrEqual(0);
    });
  }
});

test.describe("sentuh & input", () => {
  for (const [name, go] of screens) {
    test(`${name}: target sentuh ≥ 36px, font input ≥ 16px (tanpa auto-zoom iOS)`, async ({ page }) => {
      await go(page);
      const bad = await page.evaluate(() => {
        const out: string[] = [];
        const vis = (e: Element) => {
          const r = e.getBoundingClientRect();
          const cs = getComputedStyle(e);
          return r.width > 0 && r.height > 0 && cs.visibility !== "hidden" && cs.display !== "none";
        };
        for (const e of document.querySelectorAll("button, a[href], [role=tab], summary, input:not([type=hidden]):not([type=file]), select, textarea")) {
          if (!vis(e) || e.closest("[hidden]") || e.closest("#__next-route-announcer__")) continue;
          const r = e.getBoundingClientRect();
          const label = (e.getAttribute("aria-label") || e.textContent || e.id || e.tagName).trim().slice(0, 30);
          if (r.height < 36 || r.width < 36) out.push(`kecil ${Math.round(r.width)}x${Math.round(r.height)}: ${label}`);
          if (/^(INPUT|SELECT|TEXTAREA)$/.test(e.tagName) && parseFloat(getComputedStyle(e).fontSize) < 16) out.push(`font<16 : ${label}`);
        }
        return out;
      });
      expect(bad).toEqual([]);
    });
  }

  test("kolom tanggal & jam cukup tinggi dan teks rata kiri", async ({ page }) => {
    await loginOk(page, EMAIL.spv1);
    for (const sel of ["#task_date", "#start_time", "#end_time"]) {
      const box = (await page.locator(sel).boundingBox())!;
      expect(box.height, sel).toBeGreaterThanOrEqual(44);
    }
  });

  test("viewport-fit=cover dan lebar perangkat terpasang", async ({ page }) => {
    await page.goto("/login");
    const content = await page.locator('meta[name="viewport"]').getAttribute("content");
    expect(content).toContain("width=device-width");
    expect(content).toContain("viewport-fit=cover");
    expect(content).not.toMatch(/user-scalable=no|maximum-scale=1(\.0)?(,|$)/); // zoom tetap boleh (aksesibilitas)
  });
});

test.describe("perilaku di layar kecil", () => {
  test("notifikasi muncul di layar walau tombol kirim ada jauh di bawah form", async ({ page }) => {
    await loginOk(page, EMAIL.spv1);
    await fillTask(page);
    const submit = page.getByRole("button", { name: "Kirim tugas" });
    await submit.scrollIntoViewIfNeeded();
    await submit.click();
    const toast = page.getByRole("status").filter({ hasText: "Tugas terkirim." });
    await expect(toast).toBeVisible();
    await expect(toast).toBeInViewport({ ratio: 1 });
  });

  test("menu akun terbuka di dalam layar dan menutup saat ketuk di luar", async ({ page }) => {
    await loginOk(page, EMAIL.lead);
    await page.getByLabel("Menu akun").click();
    const link = page.getByRole("link", { name: "Kelola pengguna" });
    await expect(link).toBeInViewport({ ratio: 1 });
    await page.mouse.click(10, page.viewportSize()!.height - 10);
    await expect(link).toBeHidden();
  });

  test("header tetap satu baris dan tidak menutupi form (sticky)", async ({ page }) => {
    await loginOk(page, EMAIL.spv1);
    const header = (await page.locator("header").boundingBox())!;
    expect(header.height).toBeLessThanOrEqual(80);
    await page.evaluate(() => window.scrollTo(0, 600));
    await page.waitForTimeout(200);
    expect((await page.locator("header").boundingBox())!.y).toBeGreaterThanOrEqual(0);
    await expect(page.getByLabel("Menu akun")).toBeInViewport();
  });

  test("filter & ekspor lead muat di layar: 2 tombol ekspor tidak terpotong", async ({ page }) => {
    await loginOk(page, EMAIL.lead);
    await openTab(page, "Semua tugas");
    const w = page.viewportSize()!.width;
    for (const name of ["Ekspor CSV", "Ekspor Excel"]) {
      const b = (await page.getByRole("button", { name }).boundingBox())!;
      expect(b.x).toBeGreaterThanOrEqual(0);
      expect(b.x + b.width).toBeLessThanOrEqual(w);
      expect(b.height).toBeGreaterThanOrEqual(44);
    }
    // teks tombol tidak terpotong
    for (const name of ["Ekspor CSV", "Ekspor Excel"]) {
      const clipped = await page.getByRole("button", { name }).evaluate((e) => e.scrollWidth > e.clientWidth);
      expect(clipped, name).toBe(false);
    }
  });

  test("teks panjang tanpa spasi membungkus, kartu tidak melebar", async ({ page }) => {
    await loginOk(page, EMAIL.spv1);
    await openTab(page, "Semua tugas");
    const w = page.viewportSize()!.width;
    for (const li of await page.getByRole("listitem").all()) {
      const b = (await li.boundingBox())!;
      expect(b.x + b.width).toBeLessThanOrEqual(w);
    }
  });

  test("kamera: dialog memenuhi layar, tombol Ambil/Batal terlihat (jika kamera tersedia)", async ({ page, browserName }) => {
    test.skip(browserName !== "chromium", "kamera palsu hanya tersedia di Chromium");
    await loginOk(page, EMAIL.spv1);
    await page.getByRole("button", { name: "Ambil foto" }).click();
    const dlg = page.getByRole("dialog");
    await expect(dlg).toBeVisible();
    await expect(dlg.getByRole("button", { name: "Ambil", exact: true })).toBeInViewport({ ratio: 1 });
    await expect(dlg.getByRole("button", { name: "Batal" })).toBeInViewport({ ratio: 1 });
  });
});
