import { expect, test } from "@playwright/test";
import { EMAIL, FAKE, PW, loginAs, loginOk, reset } from "./helpers";

test.beforeEach(({ request }) => reset(request));

test.describe("login & sesi", () => {
  test("sandi salah → pesan error, tetap di /login", async ({ page }) => {
    await loginAs(page, EMAIL.spv1, "salah-total-123!");
    await expect(page.getByText("Email atau kata sandi salah.")).toBeVisible();
    await expect(page).toHaveURL(/\/login/);
  });

  test("email tidak terdaftar → pesan sama (tidak membocorkan akun)", async ({ page }) => {
    await loginAs(page, "tidak.ada@toyo.co.id");
    await expect(page.getByText("Email atau kata sandi salah.")).toBeVisible();
  });

  test("login benar, sesi bertahan setelah reload", async ({ page }) => {
    await loginOk(page, EMAIL.spv1);
    await expect(page).toHaveURL("/");
    await page.reload();
    await expect(page.getByLabel("Menu akun")).toHaveText("L");
    await expect(page.getByRole("heading", { name: "Tugas baru" })).toBeVisible();
  });

  test("tekan Enter di kolom sandi mengirim form", async ({ page }) => {
    await page.goto("/login");
    await page.getByLabel("Email").fill(EMAIL.spv1);
    await page.getByLabel("Kata sandi", { exact: true }).fill(PW);
    await page.keyboard.press("Enter");
    await expect(page.getByLabel("Menu akun")).toBeVisible();
  });

  test("akun dinonaktifkan → pesan khusus", async ({ page, request }) => {
    await request.post(`${FAKE}/__reset`, {
      data: { users: [{ id: "00000000-0000-4000-8000-0000000000ff", email: "off@toyo.co.id", password: PW, name: "Off", role: "spv", must: false, banned: true }] },
    });
    await loginAs(page, "off@toyo.co.id");
    await expect(page.getByText("Akun ini dinonaktifkan. Hubungi admin.")).toBeVisible();
  });

  test("halaman terproteksi mengarahkan tamu ke /login", async ({ page }) => {
    for (const p of ["/", "/password", "/admin"]) {
      await page.goto(p);
      await expect(page).toHaveURL(/\/login/);
    }
  });

  test("sudah login membuka /login → langsung ke beranda", async ({ page }) => {
    await loginOk(page, EMAIL.spv1);
    await page.goto("/login");
    await expect(page).toHaveURL("/");
  });

  test("logout → /login, beranda tidak bisa dibuka lagi", async ({ page }) => {
    await loginOk(page, EMAIL.spv1);
    await page.getByLabel("Menu akun").click();
    await page.getByRole("button", { name: "Keluar" }).click();
    await expect(page).toHaveURL(/\/login/);
    await page.goto("/");
    await expect(page).toHaveURL(/\/login/);
    await page.goBack();
    await expect(page.getByLabel("Menu akun")).toHaveCount(0);
  });

  test("sesi kedaluwarsa saat memuat data → kembali ke /login", async ({ page, request }) => {
    await loginOk(page, EMAIL.spv1);
    await request.post(`${FAKE}/__set`, { data: { jwtExpired: true } });
    await page.reload();
    await expect(page).toHaveURL(/\/login/);
  });

  test("ganti akun di browser yang sama tidak menampilkan data akun lama", async ({ page, request }) => {
    await reset(request, { tasks: [{ id: "t1", user_id: "00000000-0000-4000-8000-000000000002", task_date: "2026-12-11", start_time: "09:00:00", end_time: "10:00:00", description: "RAHASIA-SPV1", customer: "PT A", photo_path: null, status: "pending", lead_note: null }] });
    await loginOk(page, EMAIL.spv1);
    await page.getByRole("tab", { name: "Semua tugas" }).click();
    await expect(page.getByText("RAHASIA-SPV1")).toBeVisible();
    await page.getByLabel("Menu akun").click();
    await page.getByRole("button", { name: "Keluar" }).click();
    await expect(page).toHaveURL(/\/login/);
    await loginOk(page, EMAIL.spv2);
    await expect(page.getByLabel("Menu akun")).toHaveText("W");
    await page.getByRole("tab", { name: "Semua tugas" }).click();
    await expect(page.getByText("RAHASIA-SPV1")).toHaveCount(0);
    await expect(page.getByText("Belum ada tugas.")).toBeVisible();
  });
});
