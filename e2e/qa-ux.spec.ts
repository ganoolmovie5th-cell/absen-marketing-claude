import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { EMAIL, STRONG, loginOk, openTab, reset, task } from "./helpers";

test.beforeEach(({ request }) => reset(request));

const seed = [
  task(1, { status: "approved", photo_path: null }),
  task(2, { status: "pending", customer: "PT Pending" }),
  task(3, { status: "rejected", lead_note: "Foto kurang jelas" }),
  task(4, { user_id: "00000000-0000-4000-8000-000000000003", customer: "PT Widia" }),
];

async function setTheme(page: Page, theme: "light" | "dark") {
  await page.evaluate((t) => {
    localStorage.setItem("theme", t);
    document.documentElement.dataset.theme = t === "dark" ? "dark" : "";
  }, theme);
}

async function axe(page: Page, label: string) {
  const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
  const bad = r.violations.filter((v) => ["serious", "critical"].includes(v.impact ?? ""));
  expect(bad.map((v) => `${label}: ${v.id} (${v.nodes.length}) ${v.nodes[0]?.html.slice(0, 120)}`)).toEqual([]);
}

type Step = [string, (p: Page) => Promise<void>];
const screens: Step[] = [
  ["login", async (p) => void (await p.goto("/login"))],
  ["404", async (p) => void (await p.goto("/halaman-tidak-ada"))],
  ["spv: tugas saya", async (p) => void (await loginOk(p, EMAIL.spv1))],
  ["spv: semua tugas", async (p) => { await loginOk(p, EMAIL.spv1); await openTab(p, "Semua tugas"); }],
  ["lead: perlu disetujui", async (p) => { await loginOk(p, EMAIL.lead); await openTab(p, /Perlu disetujui/); }],
  ["lead: semua tugas", async (p) => { await loginOk(p, EMAIL.lead); await openTab(p, "Semua tugas"); }],
  ["lead: menu akun terbuka", async (p) => { await loginOk(p, EMAIL.lead); await p.getByLabel("Menu akun").click(); }],
  ["ganti sandi", async (p) => { await loginOk(p, EMAIL.spv1); await p.goto("/password"); await p.getByLabel("Kata sandi baru", { exact: true }).fill("abc"); }],
  ["admin", async (p) => { await loginOk(p, EMAIL.lead); await p.goto("/admin"); await expect(p.getByText(EMAIL.spv2)).toBeVisible(); }],
];

for (const theme of ["light", "dark"] as const) {
  test.describe(`aksesibilitas (axe) tema ${theme}`, () => {
    for (const [name, go] of screens) {
      test(name, async ({ page, request }) => {
        await reset(request, { tasks: seed });
        await page.goto("/login");
        await setTheme(page, theme);
        await go(page);
        await setTheme(page, theme);
        await page.waitForTimeout(250); // transisi warna
        await axe(page, `${name} [${theme}]`);
      });
    }
  });
}

test.describe("responsif: tidak ada scroll horizontal", () => {
  for (const width of [320, 360, 390, 768, 1280]) {
    test(`lebar ${width}px`, async ({ page, request }) => {
      await reset(request, { tasks: [...seed, task(5, { customer: "PT Dengan Nama Customer Yang Sangat Panjang Sekali Sampai Tidak Muat Satu Baris Di Layar Kecil", description: "kata".repeat(80) })] });
      await page.setViewportSize({ width, height: 800 });
      const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      await page.goto("/login");
      expect(await overflow(), "login").toBeLessThanOrEqual(0);
      await loginOk(page, EMAIL.lead);
      expect(await overflow(), "lead: tugas saya").toBeLessThanOrEqual(0);
      await openTab(page, /Perlu disetujui/);
      expect(await overflow(), "lead: review").toBeLessThanOrEqual(0);
      await openTab(page, "Semua tugas");
      expect(await overflow(), "lead: semua tugas").toBeLessThanOrEqual(0);
      await page.getByLabel("Menu akun").click();
      const menu = await page.getByRole("link", { name: "Ganti kata sandi" }).boundingBox();
      expect(menu!.x + menu!.width, "menu akun di dalam layar").toBeLessThanOrEqual(width);
      expect(menu!.x, "menu akun tidak terpotong kiri").toBeGreaterThanOrEqual(0);
      await page.goto("/password");
      expect(await overflow(), "password").toBeLessThanOrEqual(0);
      await page.goto("/admin");
      await expect(page.getByText(EMAIL.spv2)).toBeVisible();
      expect(await overflow(), "admin").toBeLessThanOrEqual(0);
    });
  }
});

test.describe("bahasa & tema", () => {
  test("EN: seluruh alur utama berbahasa Inggris, tersimpan setelah reload, <html lang> ikut", async ({ page }) => {
    await page.goto("/login");
    await page.getByRole("button", { name: "English" }).click();
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await expect(page.getByRole("button", { name: "Sign in" })).toBeVisible();
    await page.reload();
    await expect(page.getByRole("button", { name: "Sign in" })).toBeVisible();
    await page.getByLabel("Email").fill(EMAIL.spv1);
    await page.getByLabel("Password", { exact: true }).fill("Password1234");
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page.getByRole("heading", { name: "New task" })).toBeVisible();
    for (const l of ["Date", "Start time", "End time", "Work done", "Customer visited"]) await expect(page.getByLabel(l)).toBeVisible();
    await expect(page.getByRole("button", { name: "Submit task" })).toBeVisible();
    await page.getByLabel("Work done").fill("x");
    await page.getByLabel("Customer visited").fill("y");
    await page.getByLabel("Start time").fill("10:00");
    await page.getByLabel("End time").fill("09:00");
    await page.getByRole("button", { name: "Submit task" }).click();
    await expect(page.getByText("End time must be after start time.")).toBeVisible();
    await page.getByLabel("Account menu").click();
    await expect(page.getByRole("link", { name: "Change password" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();
  });

  test("EN: tanggal di kartu tugas memakai format Inggris, ID memakai Indonesia", async ({ page, request }) => {
    await reset(request, { tasks: [task(1)] }); // 2026-12-11 Jumat
    await loginOk(page, EMAIL.spv1);
    await openTab(page, "Semua tugas");
    await expect(page.getByText(/Jum, 11 Des 2026/)).toBeVisible();
    await page.getByRole("button", { name: "English" }).click();
    await expect(page.getByText(/Fri, 11 Dec 2026/)).toBeVisible();
  });

  test("tema: default terang, gelap tersimpan lintas halaman & reload, tanpa kedip (atribut terpasang sebelum hydrate)", async ({ page }) => {
    await page.goto("/login");
    await expect(page.locator("html")).not.toHaveAttribute("data-theme", "dark");
    await page.getByRole("button", { name: "Aktifkan mode gelap" }).click();
    await loginOk(page, EMAIL.spv1);
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await page.goto("/password");
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    // atribut sudah ada saat DOM pertama kali diparse (skrip inline di <head>)
    await page.goto("/login", { waitUntil: "commit" });
    await page.waitForFunction(() => document.documentElement.dataset.theme === "dark", undefined, { timeout: 3000 });
    await page.getByRole("button", { name: "Aktifkan mode terang" }).click();
    await page.reload();
    await expect(page.locator("html")).not.toHaveAttribute("data-theme", "dark");
  });
});

test.describe("produksi: SEO, keamanan, 404", () => {
  test("robots.txt, sitemap.xml, noindex kecuali /login, judul unik per halaman", async ({ page, request }) => {
    const robots = await (await request.get("/robots.txt")).text();
    expect(robots).toMatch(/User-Agent: \*/i);
    expect(robots).toMatch(/Allow: \/login/);
    expect(robots).toMatch(/Disallow: \//);
    expect(robots).toContain("Sitemap: https://www.absen-marketing.web.id/sitemap.xml");
    const sitemap = await (await request.get("/sitemap.xml")).text();
    expect(sitemap).toContain("<loc>https://www.absen-marketing.web.id/login</loc>");
    expect(sitemap.match(/<loc>/g)).toHaveLength(1);
    await page.goto("/login");
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /^index/);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", "https://www.absen-marketing.web.id/login");
    await page.goto("/password");
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
    const titles: string[] = [];
    for (const p of ["/login", "/halaman-tidak-ada"]) {
      await page.goto(p);
      titles.push(await page.title());
    }
    await loginOk(page, EMAIL.spv1);
    titles.push(await page.title());
    await page.goto("/password");
    titles.push(await page.title());
    expect(new Set(titles).size).toBe(titles.length);
    for (const t of titles) expect(t).toMatch(/Absen Marketing Toyo|404/);
  });

  test("header keamanan terpasang", async ({ request }) => {
    const h = (await request.get("/login")).headers();
    expect(h["x-content-type-options"]).toBe("nosniff");
    expect(h["x-frame-options"]).toBe("DENY");
    expect(h["referrer-policy"]).toBe("strict-origin-when-cross-origin");
    expect(h["permissions-policy"]).toContain("camera=(self)");
  });

  test("404 bergaya situs, tautan ke beranda berfungsi; ikon & favicon tersedia", async ({ page, request }) => {
    const res = await page.goto("/ini/tidak/ada");
    expect(res?.status()).toBe(404);
    await expect(page.getByRole("heading", { name: "Halaman tidak ditemukan" })).toBeVisible();
    await page.getByRole("link", { name: "Ke beranda" }).click();
    await expect(page).toHaveURL(/\/login/); // tamu → login
    for (const f of ["/favicon.ico", "/icon.png", "/apple-icon.png", "/logo.png", "/logo-light.png"]) {
      const r = await request.get(f);
      expect(r.status(), f).toBe(200);
      expect(r.headers()["content-type"], f).toMatch(/image\//);
    }
  });

  test("tidak ada error konsol / request gagal (kecuali analytics lokal) di alur utama", async ({ page, request }) => {
    await reset(request, { tasks: seed });
    const bad: string[] = [];
    page.on("pageerror", (e) => bad.push(`pageerror: ${e.message}`));
    page.on("console", (m) => m.type() === "error" && !/_vercel|Failed to load resource|MIME/.test(m.text()) && bad.push(`console: ${m.text()}`));
    page.on("response", (r) => r.status() >= 400 && !/_vercel|\/auth\/v1\/token|__/.test(r.url()) && !/404/.test(String(r.status())) && bad.push(`${r.status()} ${r.url()}`));
    await loginOk(page, EMAIL.lead);
    await openTab(page, /Perlu disetujui/);
    await openTab(page, "Semua tugas");
    await page.getByLabel("Menu akun").click();
    await page.getByRole("link", { name: "Kelola pengguna" }).click();
    await expect(page.getByText(EMAIL.spv2)).toBeVisible();
    await page.goto("/password");
    await page.getByLabel("Kata sandi baru", { exact: true }).fill(STRONG);
    expect(bad).toEqual([]);
  });
});
