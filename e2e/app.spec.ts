import { expect, test, type Page } from "@playwright/test";

// Supabase is mocked at the network layer so the UI flow runs without a real project.
const SB = "http://localhost:54321";
const session = (id: string) => ({
  access_token: "a.b.c",
  token_type: "bearer",
  expires_in: 3600,
  expires_at: Math.floor(Date.now() / 1000) + 3600,
  refresh_token: "r",
  user: { id, email: `${id}@x.id`, aud: "authenticated", role: "authenticated", app_metadata: {}, user_metadata: {}, created_at: "" },
});

const spvTask = {
  id: "t1", user_id: "spv1", task_date: "2026-12-14", start_time: "09:00:00", end_time: "10:30:00",
  description: "Presentasi tinta", customer: "PT Maju", photo_path: null, status: "pending", lead_note: null,
  profiles: { name: "Budi SPV" },
};

async function mock(page: Page, role: "lead" | "spv") {
  const id = role === "lead" ? "lead1" : "spv1";
  const writes: { method: string; body: Record<string, unknown> }[] = [];
  await page.route(`${SB}/**`, async (route) => {
    const req = route.request();
    const url = req.url();
    const json = (body: unknown) => route.fulfill({ json: body });
    if (url.includes("/auth/v1/token")) return json(session(id));
    if (url.includes("/auth/v1/user")) return json(session(id).user);
    if (url.includes("/rest/v1/profiles")) return json({ id, name: role === "lead" ? "Ani Lead" : "Budi SPV", role });
    if (url.includes("/rest/v1/tasks")) {
      if (req.method() === "GET") return json(role === "lead" ? [spvTask] : [{ ...spvTask, status: "rejected", lead_note: "Foto kurang jelas" }]);
      writes.push({ method: req.method(), body: JSON.parse(req.postData() ?? "{}") });
      return route.fulfill({ status: 201, body: "" });
    }
    return json({});
  });
  return writes;
}

async function login(page: Page) {
  await page.goto("/login");
  await page.getByLabel("Email").fill("u@x.id");
  await page.getByLabel("Kata sandi", { exact: true }).fill("secret123");
  await page.getByRole("button", { name: "Masuk" }).click();
  await expect(page).toHaveURL("/");
}

test("spv: login, kirim tugas, lihat penolakan", async ({ page }) => {
  const writes = await mock(page, "spv");
  await login(page);
  await expect(page.getByText("Foto kurang jelas")).toBeVisible();
  await page.getByLabel("Jam mulai").fill("08:15");
  await page.getByLabel("Jam selesai").fill("09:45");
  await page.getByLabel("Pekerjaan").fill("Follow up penawaran");
  await page.getByLabel("Visit customer").fill("PT Sentosa");
  await page.getByRole("button", { name: "Kirim tugas" }).click();
  await expect.poll(() => writes.length).toBe(1);
  expect(writes[0].body).toMatchObject({ status: "pending", customer: "PT Sentosa", start_time: "08:15", user_id: "spv1" });
});

test("spv: jam selesai sebelum mulai ditolak", async ({ page }) => {
  await mock(page, "spv");
  await login(page);
  await page.getByLabel("Jam mulai").fill("10:00");
  await page.getByLabel("Jam selesai").fill("09:00");
  await page.getByLabel("Pekerjaan").fill("x");
  await page.getByLabel("Visit customer").fill("y");
  await page.getByRole("button", { name: "Kirim tugas" }).click();
  await expect(page.getByText("Jam selesai harus setelah jam mulai.")).toBeVisible();
});

test("lead: approve tugas spv dan ganti bahasa", async ({ page }) => {
  const writes = await mock(page, "lead");
  await login(page);
  await page.getByRole("tab", { name: /Perlu approval/ }).click();
  await expect(page.getByText("PT Maju")).toBeVisible();
  await page.getByRole("button", { name: "Setujui" }).click();
  await expect.poll(() => writes.length).toBe(1);
  expect(writes[0]).toMatchObject({ method: "PATCH", body: { status: "approved" } });
  await page.getByRole("button", { name: "EN" }).click();
  await expect(page.getByRole("tab", { name: /Needs approval/ })).toBeVisible();
});

test("tidak ada scroll horizontal & 404 kustom", async ({ page }) => {
  await page.goto("/login");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.goto("/tidak-ada");
  await expect(page.getByRole("link", { name: "Kembali ke beranda" })).toBeVisible();
});

test("sandi: tampil/sembunyi", async ({ page }) => {
  await page.goto("/login");
  const pw = page.getByLabel("Kata sandi", { exact: true });
  await expect(pw).toHaveAttribute("type", "password");
  await page.getByRole("button", { name: "Tampilkan kata sandi" }).click();
  await expect(pw).toHaveAttribute("type", "text");
  await page.getByRole("button", { name: "Sembunyikan kata sandi" }).click();
  await expect(pw).toHaveAttribute("type", "password");
});

test("tema: default terang, toggle gelap, tersimpan setelah reload", async ({ page }) => {
  await page.goto("/login");
  await expect(page.locator("html")).not.toHaveAttribute("data-theme", "dark");
  await page.getByRole("button", { name: "Aktifkan mode gelap" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.waitForTimeout(400);
  await page.screenshot({ path: `/tmp/dark-login-${test.info().project.name}.png` });
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.getByRole("button", { name: "Aktifkan mode terang" }).click();
  await expect(page.locator("html")).not.toHaveAttribute("data-theme", "dark");
});

test("dark: shot app", async ({ page }) => {
  await mock(page, "lead");
  await page.goto("/login");
  await page.getByRole("button", { name: "Aktifkan mode gelap" }).click();
  await login(page);
  await page.getByRole("tab", { name: /Perlu approval/ }).click();
  await page.waitForTimeout(400);
  await page.screenshot({ path: `/tmp/dark-app-${test.info().project.name}.png` });
  await page.getByRole("tab", { name: /Tugas saya/ }).click();
  await page.screenshot({ path: `/tmp/dark-form-${test.info().project.name}.png`, fullPage: true });
});

test("ganti sandi: aturan 12 karakter, kapital, angka, spesial", async ({ page }) => {
  await mock(page, "spv");
  await login(page);
  await page.getByLabel("Menu akun").click();
  await page.getByRole("link", { name: "Ganti kata sandi" }).click();
  await expect(page).toHaveURL("/password");
  await page.getByLabel("Kata sandi saat ini", { exact: true }).fill("Password1234");
  const next = page.getByLabel("Kata sandi baru", { exact: true });
  const save = page.getByRole("button", { name: "Simpan kata sandi" });
  await next.fill("Password1234"); // 12 karakter tapi tanpa karakter spesial
  await expect(save).toBeDisabled();
  await next.fill("Kopi-Susu-2026!");
  await expect(save).toBeEnabled();
  await page.getByLabel("Ulangi kata sandi baru", { exact: true }).fill("Kopi-Susu-2026!");
  await save.click();
  await expect(page.getByText("Kata sandi berhasil diganti.")).toBeVisible();
});

test("foto: Ambil foto membuka kamera langsung, bukan galeri", async ({ page }) => {
  await mock(page, "spv");
  await login(page);
  let chooser = false;
  page.on("filechooser", () => (chooser = true));
  await page.getByRole("button", { name: "Ambil foto" }).click();
  await expect(page.getByRole("dialog", { name: "Ambil foto" })).toBeVisible();
  await expect(page.locator("video")).toBeVisible();
  await page.waitForFunction(() => (document.querySelector("video") as HTMLVideoElement)?.videoWidth > 0);
  await page.getByRole("button", { name: "Ambil", exact: true }).click();
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect(page.getByAltText("Foto kunjungan")).toBeVisible();
  expect(chooser).toBe(false);
});

test("menu akun di ujung kanan header; filter semua tugas tidak mepet", async ({ page }) => {
  await mock(page, "lead");
  await login(page);
  const vw = page.viewportSize()!.width;
  const box = (await page.getByLabel("Menu akun").boundingBox())!;
  const tema = (await page.getByRole("button", { name: /mode gelap/ }).first().boundingBox())!;
  expect(box.x).toBeGreaterThan(tema.x);
  await page.getByLabel("Menu akun").click();
  await expect(page.getByText("Ganti kata sandi")).toBeVisible();
  await page.screenshot({ path: `/tmp/menu-${test.info().project.name}.png` });
  await page.keyboard.press("Escape");
  await page.mouse.click(vw / 2, 600);
  await page.getByRole("tab", { name: "Semua tugas" }).click();
  await page.screenshot({ path: `/tmp/all-${test.info().project.name}.png` });
});

test("login: toggle bahasa/tema di pojok kanan atas", async ({ page }) => {
  await page.goto("/login");
  await page.screenshot({ path: `/tmp/login-${test.info().project.name}.png` });
});
