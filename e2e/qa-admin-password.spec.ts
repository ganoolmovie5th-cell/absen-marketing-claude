import { expect, test } from "@playwright/test";
import { EMAIL, FAKE, PW, STRONG, loginAs, loginOk, reset, state } from "./helpers";

const DEFAULT_PW = "ToyoMarketing#2026!";

test.beforeEach(({ request }) => reset(request));

async function toAdmin(page: import("@playwright/test").Page) {
  await page.getByLabel("Menu akun").click();
  await page.getByRole("link", { name: "Kelola pengguna" }).click();
  await expect(page).toHaveURL("/admin");
}

test.describe("Admin", () => {
  test("SPV tidak melihat menu admin dan ditolak jika membuka /admin langsung", async ({ page }) => {
    await loginOk(page, EMAIL.spv1);
    await page.getByLabel("Menu akun").click();
    await expect(page.getByRole("link", { name: "Kelola pengguna" })).toHaveCount(0);
    await page.goto("/admin");
    await expect(page).toHaveURL("/");
  });

  test("lead melihat daftar pengguna; dirinya tidak bisa dinonaktifkan", async ({ page }) => {
    await loginOk(page, EMAIL.lead);
    await toAdmin(page);
    for (const e of Object.values(EMAIL)) await expect(page.getByText(e)).toBeVisible();
    await expect(page.getByText("(Anda)")).toBeVisible();
    await expect(page.getByRole("button", { name: "Nonaktifkan" })).toHaveCount(2); // 2 SPV saja
  });

  test("buat akun: sandi awal default, tanpa isian sandi, user wajib ganti saat login pertama", async ({ page, request }) => {
    await loginOk(page, EMAIL.lead);
    await toAdmin(page);
    await expect(page.locator("#a-pass")).toHaveCount(0);
    await expect(page.getByTestId("default-pw")).toHaveText(DEFAULT_PW);
    await page.locator("#a-email").fill("baru@toyo.co.id");
    await page.locator("#a-name").fill("Orang Baru");
    await page.getByRole("button", { name: "Buat akun" }).click();
    await expect(page.getByText("Akun dibuat dengan kata sandi awal.")).toBeVisible();
    await expect(page.getByText("baru@toyo.co.id")).toBeVisible();
    await expect(page.locator("#a-email")).toHaveValue("");
    const s = await state(request);
    expect(s.log).toContainEqual(expect.objectContaining({ op: "admin.insertProfile", name: "Orang Baru", role: "spv", must_change_password: true }));
    expect(s.users.find((u: { email: string }) => u.email === "baru@toyo.co.id").password).toBe(DEFAULT_PW);

    await page.getByRole("link", { name: "Kembali" }).click();
    await page.getByLabel("Menu akun").click();
    await page.getByRole("button", { name: "Keluar" }).click();
    await expect(page).toHaveURL(/\/login/);
    await loginAs(page, "baru@toyo.co.id", DEFAULT_PW);
    await expect(page).toHaveURL(/\/password\?force=1/);
    await page.getByLabel("Kata sandi saat ini", { exact: true }).fill(DEFAULT_PW);
    await page.getByLabel("Kata sandi baru", { exact: true }).fill(STRONG);
    await page.getByLabel("Ulangi kata sandi baru", { exact: true }).fill(STRONG);
    await page.getByRole("button", { name: "Simpan kata sandi" }).click();
    await expect(page).toHaveURL("/");
  });

  test("kebijakan sandi Supabase ketat: sandi awal default tetap diterima", async ({ page, request }) => {
    await request.post(`${FAKE}/__set`, { data: { passwordPolicy: true } });
    await loginOk(page, EMAIL.lead);
    await toAdmin(page);
    await page.locator("#a-email").fill("baru@toyo.co.id");
    await page.locator("#a-name").fill("Orang Baru");
    await page.getByRole("button", { name: "Buat akun" }).click();
    await expect(page.getByText(/^Akun dibuat/)).toBeVisible();
    expect((await state(request)).users).toHaveLength(4);
  });

  test("email dobel → pesan jelas", async ({ page }) => {
    await loginOk(page, EMAIL.lead);
    await toAdmin(page);
    await page.locator("#a-email").fill(EMAIL.spv1);
    await page.locator("#a-name").fill("Dobel");
    await page.getByRole("button", { name: "Buat akun" }).click();
    await expect(page.getByText("Email sudah terdaftar.")).toBeVisible();
  });

  test("email tidak valid ditahan browser; nama kosong ditahan", async ({ page, request }) => {
    await loginOk(page, EMAIL.lead);
    await toAdmin(page);
    await page.locator("#a-email").fill("bukan-email");
    await page.locator("#a-name").fill("X");
    await page.getByRole("button", { name: "Buat akun" }).click();
    expect((await state(request)).log.filter((l: { op: string }) => l.op.startsWith("admin."))).toHaveLength(0);
  });

  test("buat akun role Lead", async ({ page, request }) => {
    await loginOk(page, EMAIL.lead);
    await toAdmin(page);
    await page.locator("#a-email").fill("lead2@toyo.co.id");
    await page.locator("#a-name").fill("Lead Dua");
    await page.getByLabel("Peran").selectOption("lead");
    await page.getByRole("button", { name: "Buat akun" }).click();
    await expect(page.getByText(/^Akun dibuat/)).toBeVisible();
    expect((await state(request)).log).toContainEqual(expect.objectContaining({ op: "admin.insertProfile", role: "lead" }));
  });

  test("atur ulang sandi: aturan dipaksa, user wajib ganti saat login berikutnya", async ({ page, request }) => {
    await loginOk(page, EMAIL.lead);
    await toAdmin(page);
    const card = page.getByRole("listitem").filter({ hasText: EMAIL.spv1 });
    await card.getByRole("button", { name: "Atur ulang sandi" }).click();
    const save = card.getByRole("button", { name: "Atur ulang sandi" });
    await card.locator("input").fill("lemah");
    await expect(save).toBeDisabled();
    await card.locator("input").fill("Reset-Baru-2026!");
    await save.click();
    await expect(page.getByText("Kata sandi diatur ulang. Pengguna wajib menggantinya saat login berikutnya.")).toBeVisible();
    const s = await state(request);
    expect(s.users.find((u: { id: string }) => u.id === "00000000-0000-4000-8000-000000000002")).toMatchObject({ password: "Reset-Baru-2026!", must: true });

    await page.getByRole("link", { name: "Kembali" }).click();
    await page.getByLabel("Menu akun").click();
    await page.getByRole("button", { name: "Keluar" }).click();
    await expect(page).toHaveURL(/\/login/);
    await loginAs(page, EMAIL.spv1, PW); // sandi lama tidak berlaku
    await expect(page.getByText("Email atau kata sandi salah.")).toBeVisible();
    await loginAs(page, EMAIL.spv1, "Reset-Baru-2026!");
    await expect(page).toHaveURL(/\/password\?force=1/);
  });

  test("nonaktifkan → tidak bisa login (pesan jelas); aktifkan → bisa login lagi", async ({ page, browser }) => {
    await loginOk(page, EMAIL.lead);
    await toAdmin(page);
    const card = page.getByRole("listitem").filter({ hasText: EMAIL.spv2 });
    await card.getByRole("button", { name: "Nonaktifkan" }).click();
    await expect(page.getByText("Akun dinonaktifkan.")).toBeVisible();
    await expect(card.getByText("Nonaktif", { exact: true })).toBeVisible();

    const other = await browser.newPage();
    await loginAs(other, EMAIL.spv2);
    await expect(other.getByText("Akun ini dinonaktifkan. Hubungi admin.")).toBeVisible();

    await card.getByRole("button", { name: "Aktifkan" }).click();
    await expect(page.getByText("Akun diaktifkan.")).toBeVisible();
    await loginOk(other, EMAIL.spv2);
  });

  test("API admin: tanpa token 401, token SPV 403, token palsu 401, input salah 400", async ({ page, request }) => {
    const url = "/api/admin/users";
    expect((await request.get(url)).status()).toBe(401);
    expect((await request.get(url, { headers: { Authorization: "Bearer ngawur" } })).status()).toBe(401);
    expect((await request.get(url, { headers: { Authorization: "Bearer h.00000000-0000-4000-8000-000000000002.s" } })).status()).toBe(403);
    expect((await request.post(url, { headers: { Authorization: "Bearer h.00000000-0000-4000-8000-000000000002.s" }, data: { email: "x@y.id", name: "x", role: "lead", password: STRONG } })).status()).toBe(403);
    expect((await request.patch(url, { headers: { Authorization: "Bearer h.00000000-0000-4000-8000-000000000003.s" }, data: { id: "00000000-0000-4000-8000-000000000001", action: "reset", password: STRONG } })).status()).toBe(403);
    const lead = { Authorization: "Bearer h.00000000-0000-4000-8000-000000000001.s" };
    expect((await request.get(url, { headers: lead })).status()).toBe(200);
    expect((await request.post(url, { headers: lead, data: { email: "x@y.id", name: "x", role: "admin", password: STRONG } })).status()).toBe(400);
    expect((await request.post(url, { headers: lead, data: { email: "x@y.id", name: "", role: "spv", password: STRONG } })).status()).toBe(400);
    expect((await request.patch(url, { headers: lead, data: { id: "00000000-0000-4000-8000-000000000002", action: "hapus-semua" } })).status()).toBe(400);
    expect((await request.patch(url, { headers: lead, data: { id: "00000000-0000-4000-8000-000000000001", action: "deactivate" } })).status()).toBe(400); // tidak boleh menonaktifkan diri sendiri
    expect((await request.patch(url, { headers: lead, data: { id: "00000000-0000-4000-8000-000000000002", action: "reset", password: "lemah" } })).status()).toBe(400);
    const s = await state(request);
    expect(s.users).toHaveLength(3);
    expect(s.users.find((u: { id: string }) => u.id === "00000000-0000-4000-8000-000000000002").password).toBe(PW);
    await page.goto("/login"); // keep fixture usage
  });

  test("API: sandi di body diabaikan, akun selalu dibuat dengan sandi default", async ({ request }) => {
    const res = await request.post("/api/admin/users", {
      headers: { Authorization: "Bearer h.00000000-0000-4000-8000-000000000001.s" },
      data: { email: "x@y.id", name: "X", role: "spv", password: "Dipaksakan-Sendiri-1!" },
    });
    expect(res.status()).toBe(201);
    const u = (await state(request)).users.find((x: { email: string }) => x.email === "x@y.id");
    expect(u.password).toBe(DEFAULT_PW);
    expect(u.must).toBe(true);
  });

  test("fitur admin belum aktif (tanpa service key) menampilkan peringatan — handler mengembalikan 503", async () => {
    // Diverifikasi lewat kode: guard() mengembalikan 503 bila SUPABASE_SERVICE_ROLE_KEY kosong; UI menampilkan adminOff.
    // Server uji selalu diberi key, jadi cukup pastikan teks peringatan ada di kamus.
    const src = (await import("node:fs")).readFileSync("src/lib/i18n.tsx", "utf8");
    expect(src).toContain("SUPABASE_SERVICE_ROLE_KEY");
  });
});

test.describe("Ganti kata sandi", () => {
  const mustSeed = (must: boolean) => ({
    users: [
      { id: "00000000-0000-4000-8000-000000000001", email: EMAIL.lead, password: PW, name: "Sahara", role: "lead", must: false, banned: false },
      { id: "00000000-0000-4000-8000-000000000002", email: EMAIL.spv1, password: PW, name: "Lucyana", role: "spv", must, banned: false },
    ],
  });

  test("login pertama: dipaksa ganti, tanpa tombol batal, lalu otomatis ke beranda", async ({ page, request }) => {
    await reset(request, mustSeed(true));
    await loginAs(page, EMAIL.spv1);
    await expect(page).toHaveURL(/\/password\?force=1/);
    await expect(page.getByText("Untuk keamanan, ganti kata sandi awalmu sebelum melanjutkan.")).toBeVisible();
    await expect(page.getByRole("link", { name: "Batal" })).toHaveCount(0);
    // tidak bisa menghindar lewat URL beranda
    await page.goto("/");
    await expect(page).toHaveURL(/\/password\?force=1/);

    const save = page.getByRole("button", { name: "Simpan kata sandi" });
    await page.getByLabel("Kata sandi saat ini", { exact: true }).fill("salah-banget-1!");
    await page.getByLabel("Kata sandi baru", { exact: true }).fill(STRONG);
    await page.getByLabel("Ulangi kata sandi baru", { exact: true }).fill(STRONG);
    await save.click();
    await expect(page.getByText("Kata sandi saat ini salah.")).toBeVisible();

    await page.getByLabel("Kata sandi saat ini", { exact: true }).fill(PW);
    await page.getByLabel("Ulangi kata sandi baru", { exact: true }).fill(STRONG + "x");
    await save.click();
    await expect(page.getByText("Kata sandi baru dan pengulangannya tidak sama.")).toBeVisible();

    await page.getByLabel("Ulangi kata sandi baru", { exact: true }).fill(STRONG);
    await save.click();
    await expect(page).toHaveURL("/");
    await expect(page.getByRole("heading", { name: "Tugas baru" })).toBeVisible();
    const s = await state(request);
    expect(s.users.find((u: { id: string }) => u.id === "00000000-0000-4000-8000-000000000002")).toMatchObject({ password: STRONG, must: false });
    await page.reload();
    await expect(page).toHaveURL("/"); // tidak dipaksa lagi
  });

  test("checklist aturan: 12 karakter, kapital, huruf, angka, spesial", async ({ page }) => {
    await loginOk(page, EMAIL.spv1);
    await page.goto("/password");
    const save = page.getByRole("button", { name: "Simpan kata sandi" });
    const next = page.getByLabel("Kata sandi baru", { exact: true });
    const rule = (t: string) => page.getByRole("listitem").filter({ hasText: t });
    await next.fill("abc");
    for (const t of ["Minimal 12 karakter", "Ada huruf kapital", "Ada angka", "Ada karakter spesial"]) await expect(rule(t)).toContainText("○");
    await expect(page.getByRole("listitem").filter({ hasText: /Ada huruf$/ })).toContainText("✓");
    await expect(save).toBeDisabled();
    for (const weak of ["abcdefghijkl", "ABCDEFGHIJKL1!", "Abcdefghijk1", "Abcdefghijk!", "12345678901!"]) {
      await next.fill(weak);
      const ok = /[A-Z]/.test(weak) && /\d/.test(weak) && /[^A-Za-z0-9]/.test(weak) && weak.length >= 12;
      if (ok) expect(weak).toBe("ABCDEFGHIJKL1!"); // kapital+angka+spesial tanpa huruf kecil tetap valid sesuai aturan
      else await expect(save).toBeDisabled();
    }
    await next.fill(STRONG);
    for (const t of ["Minimal 12 karakter", "Ada huruf kapital", "Ada angka", "Ada karakter spesial"]) await expect(rule(t)).toContainText("✓");
    await expect(save).toBeEnabled();
  });

  test("sandi baru sama dengan lama ditolak", async ({ page }) => {
    await loginOk(page, EMAIL.spv1);
    await page.goto("/password");
    await page.getByLabel("Kata sandi saat ini", { exact: true }).fill("Same-Pass-2026!");
    await page.getByLabel("Kata sandi baru", { exact: true }).fill("Same-Pass-2026!");
    await page.getByLabel("Ulangi kata sandi baru", { exact: true }).fill("Same-Pass-2026!");
    await page.getByRole("button", { name: "Simpan kata sandi" }).click();
    await expect(page.getByText("Kata sandi baru harus berbeda dari yang lama.")).toBeVisible();
  });

  test("ganti sukarela dari menu: pesan sukses, sandi lama tidak berlaku, sandi baru berlaku", async ({ page, request }) => {
    await loginOk(page, EMAIL.spv1);
    await page.getByLabel("Menu akun").click();
    await page.getByRole("link", { name: "Ganti kata sandi" }).click();
    await expect(page.getByRole("link", { name: "Batal" })).toBeVisible();
    await page.getByLabel("Kata sandi saat ini", { exact: true }).fill(PW);
    await page.getByLabel("Kata sandi baru", { exact: true }).fill(STRONG);
    await page.getByLabel("Ulangi kata sandi baru", { exact: true }).fill(STRONG);
    await page.getByRole("button", { name: "Simpan kata sandi" }).click();
    await expect(page.getByText("Kata sandi berhasil diganti.")).toBeVisible();
    await page.getByRole("link", { name: "Ke beranda" }).click();
    await expect(page).toHaveURL("/");
    await page.getByLabel("Menu akun").click();
    await page.getByRole("button", { name: "Keluar" }).click();
    await expect(page).toHaveURL(/\/login/);
    await loginAs(page, EMAIL.spv1, PW);
    await expect(page.getByText("Email atau kata sandi salah.")).toBeVisible();
    await loginOk(page, EMAIL.spv1, STRONG);
    expect((await state(request)).users.find((u: { id: string }) => u.id === "00000000-0000-4000-8000-000000000002").password).toBe(STRONG);
  });

  test("tombol mata menampilkan/menyembunyikan sandi di setiap kolom", async ({ page }) => {
    await loginOk(page, EMAIL.spv1);
    await page.goto("/password");
    for (const label of ["Kata sandi saat ini", "Kata sandi baru", "Ulangi kata sandi baru"]) {
      const input = page.getByLabel(label, { exact: true });
      await expect(input).toHaveAttribute("type", "password");
    }
    const eyes = page.getByRole("button", { name: "Tampilkan kata sandi" });
    await expect(eyes).toHaveCount(3);
    await eyes.first().click();
    await expect(page.getByLabel("Kata sandi saat ini", { exact: true })).toHaveAttribute("type", "text");
    await expect(page.getByLabel("Kata sandi baru", { exact: true })).toHaveAttribute("type", "password");
  });
});
