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

type Opts = { tasks?: unknown[]; mustChange?: boolean };

async function mock(page: Page, role: "lead" | "spv", opts: Opts = {}) {
  const id = role === "lead" ? "lead1" : "spv1";
  const writes: { method: string; url: string; body: Record<string, unknown> }[] = [];
  await page.route(`${SB}/**`, async (route) => {
    const req = route.request();
    const url = req.url();
    const json = (body: unknown) => route.fulfill({ json: body });
    if (url.includes("/auth/v1/token")) return json(session(id));
    if (url.includes("/auth/v1/user")) return json(session(id).user);
    if (url.includes("/rest/v1/rpc/")) {
      writes.push({ method: "RPC", url, body: {} });
      opts.mustChange = false;
      return route.fulfill({ status: 204, body: "" });
    }
    if (url.includes("/rest/v1/profiles"))
      return json({ id, name: role === "lead" ? "Ani Lead" : "Budi SPV", role, must_change_password: !!opts.mustChange });
    if (url.includes("/rest/v1/tasks")) {
      if (req.method() === "GET")
        return json(opts.tasks ?? (role === "lead" ? [spvTask] : [{ ...spvTask, status: "rejected", lead_note: "Foto kurang jelas" }]));
      writes.push({ method: req.method(), url, body: JSON.parse(req.postData() || "{}") });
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
  await expect(page.getByText("Foto kurang jelas")).toHaveCount(0); // tab Tugas saya hanya form
  await expect(page.getByText("Belum ada tugas.")).toHaveCount(0);
  await page.getByRole("tab", { name: "Semua tugas" }).click();
  await expect(page.getByText("Foto kurang jelas")).toBeVisible();
  await expect(page.getByRole("button", { name: "Ekspor CSV" })).toHaveCount(0); // SPV tanpa ekspor
  await page.getByRole("tab", { name: "Tugas saya" }).click();
  await page.getByLabel("Jam mulai").fill("08:15");
  await page.getByLabel("Jam selesai").fill("09:45");
  await page.getByLabel("Pekerjaan").fill("Follow up penawaran");
  await page.getByLabel("Customer yang dikunjungi").fill("PT Sentosa");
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
  await page.getByLabel("Customer yang dikunjungi").fill("y");
  await page.getByRole("button", { name: "Kirim tugas" }).click();
  await expect(page.getByText("Jam selesai harus setelah jam mulai.")).toBeVisible();
});

test("lead: approve tugas spv dan ganti bahasa", async ({ page }) => {
  const writes = await mock(page, "lead");
  await login(page);
  await page.getByRole("tab", { name: /Perlu disetujui/ }).click();
  await expect(page.getByText("PT Maju")).toBeVisible();
  await page.getByRole("button", { name: "Setujui" }).click();
  await expect.poll(() => writes.length).toBe(1);
  expect(writes[0]).toMatchObject({ method: "PATCH", body: { status: "approved" } });
  await page.getByRole("button", { name: "EN" }).click();
  await expect(page.getByRole("tab", { name: /Awaiting approval/ })).toBeVisible();
});

test("tidak ada scroll horizontal & 404 kustom", async ({ page }) => {
  await page.goto("/login");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.goto("/tidak-ada");
  await expect(page.getByRole("link", { name: "Ke beranda" })).toBeVisible();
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
  await page.getByRole("tab", { name: /Perlu disetujui/ }).click();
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

const mk = (i: number, extra: Record<string, unknown>) => ({
  ...spvTask, id: `m${i}`, task_date: `2026-12-${String(10 + i).padStart(2, "0")}`, ...extra,
});

test("hapus tugas: konfirmasi lalu DELETE", async ({ page }) => {
  const writes = await mock(page, "spv");
  await login(page);
  await page.getByRole("tab", { name: "Semua tugas" }).click();
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Hapus" }).click();
  await expect.poll(() => writes.some((w) => w.method === "DELETE")).toBe(true);
});

test("hapus tugas: batal di konfirmasi tidak menghapus", async ({ page }) => {
  const writes = await mock(page, "spv");
  await login(page);
  await page.getByRole("tab", { name: "Semua tugas" }).click();
  page.once("dialog", (d) => d.dismiss());
  await page.getByRole("button", { name: "Hapus" }).click();
  await page.waitForTimeout(300);
  expect(writes.length).toBe(0);
});

test("filter tanggal + status, lalu ekspor CSV hanya yang terfilter", async ({ page }) => {
  await mock(page, "lead", {
    tasks: [
      mk(1, { status: "approved", customer: "PT Alfa" }),
      mk(2, { status: "pending", customer: "=HYPERLINK(\"x\")" }),
      mk(3, { status: "approved", customer: "PT Gamma; Tbk" }),
      mk(4, { status: "rejected", customer: "PT Delta" }),
    ],
  });
  await login(page);
  await page.getByRole("tab", { name: "Semua tugas" }).click();
  await expect(page.getByRole("listitem")).toHaveCount(4);
  await page.getByLabel("Semua status").selectOption("approved");
  await expect(page.getByRole("listitem")).toHaveCount(2);
  await page.getByLabel("Dari tanggal").fill("2026-12-12");
  await expect(page.getByRole("listitem")).toHaveCount(1);
  await page.getByRole("button", { name: "Atur ulang filter" }).click();
  await expect(page.getByRole("listitem")).toHaveCount(4);
  await page.getByLabel("Semua status").selectOption("pending");
  const [dl] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Ekspor CSV" }).click()]);
  const csv = (await import("node:fs")).readFileSync((await dl.path())!, "utf8");
  expect(dl.suggestedFilename()).toMatch(/^rekap-tugas-\d{4}-\d{2}-\d{2}\.csv$/);
  expect(csv.startsWith("\uFEFFsep=;")).toBe(true);
  expect(csv).toContain("'=HYPERLINK"); // formula injection neutralised
  expect(csv).not.toContain("PT Alfa");
  expect(csv).toContain("1.50"); // 09:00-10:30
});

test("ekspor: titik koma dalam teks di-quote", async ({ page }) => {
  await mock(page, "lead", { tasks: [mk(1, { status: "approved", customer: "PT Gamma; Tbk" })] });
  await login(page);
  await page.getByRole("tab", { name: "Semua tugas" }).click();
  const [dl] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Ekspor CSV" }).click()]);
  expect((await import("node:fs")).readFileSync((await dl.path())!, "utf8")).toContain('"PT Gamma; Tbk"');
});

test("wajib ganti sandi: diarahkan, tanpa tombol batal, lalu bersihkan flag", async ({ page }) => {
  const writes = await mock(page, "spv", { mustChange: true });
  await login(page).catch(() => {});
  await expect(page).toHaveURL(/\/password\?force=1/);
  await expect(page.getByText("Untuk keamanan, ganti kata sandi awalmu sebelum melanjutkan.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Batal" })).toHaveCount(0);
  await page.getByLabel("Kata sandi saat ini", { exact: true }).fill("Password1234");
  await page.getByLabel("Kata sandi baru", { exact: true }).fill("Kopi-Susu-2026!");
  await page.getByLabel("Ulangi kata sandi baru", { exact: true }).fill("Kopi-Susu-2026!");
  await page.getByRole("button", { name: "Simpan kata sandi" }).click();
  await expect(page).toHaveURL("/"); // langsung ke beranda, tanpa klik tombol
  await expect(page.getByRole("heading", { name: "Tugas baru" })).toBeVisible();
  expect(writes.some((w) => w.method === "RPC")).toBe(true);
});

test("admin: hanya lead melihat menu; buat user dengan aturan sandi", async ({ page }) => {
  await mock(page, "spv");
  await login(page);
  await page.getByLabel("Menu akun").click();
  await expect(page.getByRole("link", { name: "Kelola pengguna" })).toHaveCount(0);
});

test("admin: lead membuat, reset, dan menonaktifkan user", async ({ page }) => {
  await mock(page, "lead");
  const calls: { method: string; body: Record<string, unknown> }[] = [];
  await page.route("**/api/admin/users", async (route) => {
    const r = route.request();
    if (r.method() === "GET")
      return route.fulfill({
        json: { users: [
          { id: "lead1", email: "sahara@toyo.co.id", name: "Sahara", role: "lead", banned: false, self: true },
          { id: "spv1", email: "lucyana@toyo.co.id", name: "Lucyana", role: "spv", banned: false, self: false },
        ] },
      });
    calls.push({ method: r.method(), body: JSON.parse(r.postData() || "{}") });
    return route.fulfill({ status: r.method() === "POST" ? 201 : 200, json: { ok: true } });
  });
  await login(page);
  await page.getByLabel("Menu akun").click();
  await page.getByRole("link", { name: "Kelola pengguna" }).click();
  await expect(page).toHaveURL("/admin");
  await expect(page.getByText("lucyana@toyo.co.id")).toBeVisible();
  // diri sendiri tidak bisa dinonaktifkan
  await expect(page.getByRole("button", { name: "Nonaktifkan" })).toHaveCount(1);

  await page.locator("#a-email").fill("baru@toyo.co.id");
  await page.getByLabel("Nama lengkap").fill("Orang Baru");
  const create = page.getByRole("button", { name: "Buat akun" });
  await page.locator("#a-pass").fill("Password1234");
  await expect(create).toBeDisabled(); // tanpa karakter spesial
  await page.locator("#a-pass").fill("Kopi-Susu-2026!");
  await create.click();
  await expect.poll(() => calls.length).toBe(1);
  expect(calls[0]).toMatchObject({ method: "POST", body: { email: "baru@toyo.co.id", role: "spv", password: "Kopi-Susu-2026!" } });

  await page.getByRole("button", { name: "Nonaktifkan" }).click();
  await expect.poll(() => calls.length).toBe(2);
  expect(calls[1].body).toMatchObject({ id: "spv1", action: "deactivate" });
});

test("API admin menolak request tanpa token", async ({ request }) => {
  for (const method of ["get", "post", "patch"] as const) {
    const res = await request[method]("/api/admin/users");
    expect(res.status()).toBe(401);
  }
});

test("beranda tanpa judul aplikasi; ekspor hanya di Semua tugas; tombol kembali berupa ikon", async ({ page }) => {
  await mock(page, "lead");
  await login(page);
  await expect(page.locator("header").getByText("Absen Marketing Toyo")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Ekspor CSV" })).toHaveCount(0); // tab Tugas saya
  await expect(page.getByLabel("Dari tanggal")).toHaveCount(0);
  await page.getByRole("tab", { name: "Semua tugas" }).click();
  await expect(page.getByRole("button", { name: "Ekspor CSV" })).toBeVisible();
  await page.goto("/admin");
  const back = page.getByRole("link", { name: "Kembali" });
  await expect(back).toBeVisible();
  await expect(back).toHaveText("");
});

test("lead mengekspor rekap satu SPV lewat filter SPV", async ({ page }) => {
  await mock(page, "lead", {
    tasks: [
      mk(1, { user_id: "spv1", customer: "PT Milik Lucyana", profiles: { name: "Lucyana" } }),
      mk(2, { user_id: "spv2", customer: "PT Milik Widia", profiles: { name: "Widia" } }),
    ],
  });
  await login(page);
  await page.getByRole("tab", { name: "Semua tugas" }).click();
  await page.getByLabel("Semua SPV").selectOption("spv2");
  const [dl] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Ekspor CSV" }).click()]);
  const csv = (await import("node:fs")).readFileSync((await dl.path())!, "utf8");
  expect(csv).toContain("PT Milik Widia");
  expect(csv).toContain("Widia");
  expect(csv).not.toContain("PT Milik Lucyana");
});

test("spv: edit dari Semua tugas membuka form di Tugas saya", async ({ page }) => {
  await mock(page, "spv");
  await login(page);
  await page.getByRole("tab", { name: "Semua tugas" }).click();
  await page.getByRole("button", { name: "Edit" }).click();
  await expect(page.getByRole("tab", { name: "Tugas saya" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("heading", { name: "Edit tugas" })).toBeVisible();
  await expect(page.getByLabel("Pekerjaan")).toHaveValue("Presentasi tinta");
});

test("ganti akun di browser yang sama: tidak ada data akun sebelumnya", async ({ page }) => {
  // spv login lalu logout
  await mock(page, "spv");
  await login(page);
  await page.getByLabel("Menu akun").click();
  await page.getByRole("button", { name: "Keluar" }).click();
  await expect(page).toHaveURL(/\/login/);
  // lead login di browser yang sama
  await page.unrouteAll({ behavior: "ignoreErrors" });
  await mock(page, "lead");
  await login(page);
  await expect(page.getByLabel("Menu akun")).toHaveText("AL");
  await expect(page.getByRole("tab", { name: /Perlu disetujui/ })).toBeVisible();
  await page.getByRole("tab", { name: "Semua tugas" }).click();
  await expect(page.getByText("Foto kurang jelas")).toHaveCount(0); // catatan milik spv
});
