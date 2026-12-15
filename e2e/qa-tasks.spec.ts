import { expect, test } from "@playwright/test";
import { EMAIL, failNext, fillTask, loginOk, openTab, png, reset, state, task } from "./helpers";

test.beforeEach(({ request }) => reset(request));

const photoPath = "00000000-0000-4000-8000-000000000002/old.jpg";

test.describe("SPV: input tugas", () => {
  test("kirim tugas: notifikasi, tersimpan pending dengan data ter-trim, tampil di Semua tugas", async ({ page, request }) => {
    await loginOk(page, EMAIL.spv1);
    await fillTask(page, { job: "  Presentasi tinta  ", customer: "  PT Sentosa " });
    await page.getByRole("button", { name: "Kirim tugas" }).click();
    await expect(page.getByText("Tugas terkirim. Menunggu persetujuan lead.")).toBeVisible();
    const s = await state(request);
    expect(s.tasks).toHaveLength(1);
    expect(s.tasks[0]).toMatchObject({ user_id: "00000000-0000-4000-8000-000000000002", status: "pending", description: "Presentasi tinta", customer: "PT Sentosa", start_time: "08:15", end_time: "09:45" });
    await expect(page.getByLabel("Pekerjaan")).toHaveValue(""); // form dikosongkan
    await openTab(page, "Semua tugas");
    await expect(page.getByText("PT Sentosa")).toBeVisible();
    await expect(page.locator(".badge-pending")).toHaveText("Menunggu");
  });

  test("validasi: kolom hanya spasi ditolak, jam selesai harus setelah mulai, tidak ada request tulis", async ({ page, request }) => {
    await loginOk(page, EMAIL.spv1);
    await fillTask(page, { job: "   ", customer: "x" });
    await page.getByRole("button", { name: "Kirim tugas" }).click();
    await expect(page.getByText("Semua kolom wajib diisi.")).toBeVisible();
    await fillTask(page, { start: "10:00", end: "10:00" });
    await page.getByRole("button", { name: "Kirim tugas" }).click();
    await expect(page.getByText("Jam selesai harus setelah jam mulai.")).toBeVisible();
    expect((await state(request)).tasks).toHaveLength(0);
  });

  test("teks panjang dibatasi (deskripsi 1000, customer 150)", async ({ page }) => {
    await loginOk(page, EMAIL.spv1);
    await page.getByLabel("Pekerjaan").fill("a".repeat(1300));
    await page.getByLabel("Customer yang dikunjungi").fill("b".repeat(300));
    expect((await page.getByLabel("Pekerjaan").inputValue()).length).toBe(1000);
    expect((await page.getByLabel("Customer yang dikunjungi").inputValue()).length).toBe(150);
  });

  test("foto dari galeri: preview, upload ke folder sendiri, tampil di daftar", async ({ page, request }) => {
    await loginOk(page, EMAIL.spv1);
    await fillTask(page);
    await page.locator('input[type="file"]').nth(1).setInputFiles({ name: "a.png", mimeType: "image/png", buffer: png });
    await expect(page.getByAltText("Foto kunjungan")).toBeVisible();
    await page.getByRole("button", { name: "Kirim tugas" }).click();
    await expect(page.getByText("Tugas terkirim.")).toBeVisible();
    const s = await state(request);
    expect(s.tasks[0].photo_path).toMatch(/^00000000-0000-4000-8000-000000000002\/[0-9a-f-]+\.jpg$/);
    expect(Object.keys(s.objects)).toEqual([s.tasks[0].photo_path]);
    await openTab(page, "Semua tugas");
    const img = page.getByAltText("Foto kunjungan");
    await expect(img).toBeVisible();
    await expect.poll(() => img.evaluate((e: HTMLImageElement) => e.naturalWidth)).toBeGreaterThan(0);
  });

  test("hapus foto sebelum kirim: tidak ada upload", async ({ page, request }) => {
    await loginOk(page, EMAIL.spv1);
    await fillTask(page);
    await page.locator('input[type="file"]').nth(1).setInputFiles({ name: "a.png", mimeType: "image/png", buffer: png });
    await page.getByRole("button", { name: "Hapus foto" }).click();
    await expect(page.getByAltText("Foto kunjungan")).toHaveCount(0);
    await page.getByRole("button", { name: "Kirim tugas" }).click();
    await expect(page.getByText("Tugas terkirim.")).toBeVisible();
    const s = await state(request);
    expect(s.tasks[0].photo_path).toBeNull();
    expect(Object.keys(s.objects)).toHaveLength(0);
  });

  test("kamera: ambil foto langsung lalu kirim", async ({ page, request }) => {
    await loginOk(page, EMAIL.spv1);
    await fillTask(page);
    await page.getByRole("button", { name: "Ambil foto" }).click();
    await page.waitForFunction(() => (document.querySelector("video") as HTMLVideoElement)?.videoWidth > 0);
    await page.getByRole("button", { name: "Ambil", exact: true }).click();
    await expect(page.getByAltText("Foto kunjungan")).toBeVisible();
    await page.getByRole("button", { name: "Kirim tugas" }).click();
    await expect(page.getByText("Tugas terkirim.")).toBeVisible();
    expect((await state(request)).tasks[0].photo_path).toMatch(/^00000000-0000-4000-8000-000000000002\//);
  });

  test("kamera: Escape dan tombol Batal menutup tanpa foto", async ({ page }) => {
    await loginOk(page, EMAIL.spv1);
    await page.getByRole("button", { name: "Ambil foto" }).click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toBeHidden();
    await page.getByRole("button", { name: "Ambil foto" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Batal" }).click();
    await expect(page.getByRole("dialog")).toBeHidden();
    await expect(page.getByAltText("Foto kunjungan")).toHaveCount(0);
  });

  test("kamera ditolak/tidak ada → jatuh ke pemilih file, bukan error", async ({ page }) => {
    await page.addInitScript(() => {
      navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException("denied", "NotAllowedError"));
    });
    await loginOk(page, EMAIL.spv1);
    const chooser = page.waitForEvent("filechooser");
    await page.getByRole("button", { name: "Ambil foto" }).click();
    await chooser;
    await expect(page.getByRole("dialog")).toHaveCount(0);
  });

  test("simpan gagal setelah upload → foto yatim dibersihkan, tugas tidak tersimpan, ada pesan", async ({ page, request }) => {
    await loginOk(page, EMAIL.spv1);
    await fillTask(page);
    await page.locator('input[type="file"]').nth(1).setInputFiles({ name: "a.png", mimeType: "image/png", buffer: png });
    await failNext(request, { "POST /rest/v1/tasks": 1 });
    await page.getByRole("button", { name: "Kirim tugas" }).click();
    await expect(page.getByText("Gagal menyimpan. Coba lagi.")).toBeVisible();
    const s = await state(request);
    expect(s.tasks).toHaveLength(0);
    expect(Object.keys(s.objects)).toHaveLength(0);
    // bisa dicoba lagi
    await page.getByRole("button", { name: "Kirim tugas" }).click();
    await expect(page.getByText("Tugas terkirim.")).toBeVisible();
  });

  test("tombol kirim dinonaktifkan saat proses (tidak dobel kirim)", async ({ page, request }) => {
    await loginOk(page, EMAIL.spv1);
    await fillTask(page);
    const btn = page.getByRole("button", { name: "Kirim tugas" });
    await btn.dblclick();
    await expect(page.getByText("Tugas terkirim.")).toBeVisible();
    expect((await state(request)).tasks).toHaveLength(1);
  });
});

test.describe("SPV: daftar, edit, hapus", () => {
  const rejected = task(1, { status: "rejected", lead_note: "Foto kurang jelas", photo_path: photoPath });

  test("hanya melihat tugas sendiri; catatan penolakan tampil; tugas disetujui terkunci", async ({ page, request }) => {
    await reset(request, {
      tasks: [rejected, task(2, { status: "approved", customer: "PT Disetujui" }), task(3, { user_id: "00000000-0000-4000-8000-000000000003", customer: "PT Milik Widia" })],
      objects: [photoPath],
    });
    await loginOk(page, EMAIL.spv1);
    await openTab(page, "Semua tugas");
    await expect(page.getByText("PT Milik Widia")).toHaveCount(0);
    await expect(page.getByText("Catatan dari lead:")).toBeVisible();
    await expect(page.getByText("Foto kurang jelas")).toBeVisible();
    const approved = page.getByRole("listitem").filter({ hasText: "PT Disetujui" });
    await expect(approved.getByRole("button", { name: "Edit" })).toHaveCount(0);
    await expect(approved.getByRole("button", { name: "Hapus" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Ekspor CSV" })).toHaveCount(0);
  });

  test("edit tugas ditolak: form terisi, ganti foto, kirim ulang → pending, catatan hilang, foto lama dihapus", async ({ page, request }) => {
    await reset(request, { tasks: [rejected], objects: [photoPath] });
    await loginOk(page, EMAIL.spv1);
    await openTab(page, "Semua tugas");
    await page.getByRole("button", { name: "Edit" }).click();
    await expect(page.getByRole("heading", { name: "Edit tugas" })).toBeVisible();
    await expect(page.getByLabel("Pekerjaan")).toHaveValue("Pekerjaan 1");
    await expect(page.getByLabel("Customer yang dikunjungi")).toHaveValue("PT Customer 1");
    await expect(page.getByLabel("Jam mulai")).toHaveValue("09:00");
    await expect(page.getByAltText("Foto kunjungan")).toBeVisible();
    await page.getByLabel("Pekerjaan").fill("Sudah diperbaiki");
    await page.locator('input[type="file"]').nth(1).setInputFiles({ name: "b.png", mimeType: "image/png", buffer: png });
    await page.getByRole("button", { name: "Simpan & kirim ulang" }).click();
    await expect(page.getByText("Perubahan disimpan. Menunggu persetujuan lead.")).toBeVisible();
    const s = await state(request);
    expect(s.tasks[0]).toMatchObject({ status: "pending", lead_note: null, description: "Sudah diperbaiki" });
    expect(s.tasks[0].photo_path).not.toBe(photoPath);
    expect(s.objects[photoPath]).toBeUndefined();
    expect(Object.keys(s.objects)).toEqual([s.tasks[0].photo_path]);
    await expect(page.getByRole("heading", { name: "Tugas baru" })).toBeVisible(); // kembali ke form kosong
  });

  test("edit: hapus foto lama tanpa foto pengganti", async ({ page, request }) => {
    await reset(request, { tasks: [rejected], objects: [photoPath] });
    await loginOk(page, EMAIL.spv1);
    await openTab(page, "Semua tugas");
    await page.getByRole("button", { name: "Edit" }).click();
    await page.getByRole("button", { name: "Hapus foto" }).click();
    await page.getByRole("button", { name: "Simpan & kirim ulang" }).click();
    await expect(page.getByText("Perubahan disimpan")).toBeVisible();
    const s = await state(request);
    expect(s.tasks[0].photo_path).toBeNull();
    expect(Object.keys(s.objects)).toHaveLength(0);
  });

  test("edit gagal: foto lama tidak hilang", async ({ page, request }) => {
    await reset(request, { tasks: [rejected], objects: [photoPath] });
    await loginOk(page, EMAIL.spv1);
    await openTab(page, "Semua tugas");
    await page.getByRole("button", { name: "Edit" }).click();
    await page.locator('input[type="file"]').nth(1).setInputFiles({ name: "b.png", mimeType: "image/png", buffer: png });
    await failNext(request, { "PATCH /rest/v1/tasks": 1 });
    await page.getByRole("button", { name: "Simpan & kirim ulang" }).click();
    await expect(page.getByText("Gagal menyimpan. Coba lagi.")).toBeVisible();
    const s = await state(request);
    expect(s.objects[photoPath]).toBe(true); // foto lama aman
    expect(Object.keys(s.objects)).toEqual([photoPath]); // foto baru yang yatim dibersihkan
    expect(s.tasks[0].status).toBe("rejected");
  });

  test("edit lalu Batal kembali ke form kosong", async ({ page, request }) => {
    await reset(request, { tasks: [rejected], objects: [photoPath] });
    await loginOk(page, EMAIL.spv1);
    await openTab(page, "Semua tugas");
    await page.getByRole("button", { name: "Edit" }).click();
    await page.getByRole("button", { name: "Batal" }).click();
    await expect(page.getByRole("heading", { name: "Tugas baru" })).toBeVisible();
    await expect(page.getByLabel("Pekerjaan")).toHaveValue("");
  });

  test("hapus: konfirmasi, tugas + foto terhapus, ada notifikasi", async ({ page, request }) => {
    await reset(request, { tasks: [rejected], objects: [photoPath] });
    await loginOk(page, EMAIL.spv1);
    await openTab(page, "Semua tugas");
    page.once("dialog", (d) => {
      expect(d.message()).toBe("Hapus tugas ini? Tindakan ini tidak bisa dibatalkan.");
      d.accept();
    });
    await page.getByRole("button", { name: "Hapus" }).click();
    await expect(page.getByText("Tugas dihapus.")).toBeVisible();
    await expect(page.getByText("Belum ada tugas.")).toBeVisible();
    const s = await state(request);
    expect(s.tasks).toHaveLength(0);
    expect(Object.keys(s.objects)).toHaveLength(0);
  });

  test("hapus gagal: pesan inline, aplikasi tetap bisa dipakai (bukan layar error penuh)", async ({ page, request }) => {
    await reset(request, { tasks: [rejected] });
    await loginOk(page, EMAIL.spv1);
    await openTab(page, "Semua tugas");
    await failNext(request, { "DELETE /rest/v1/tasks": 1 });
    page.once("dialog", (d) => d.accept());
    await page.getByRole("button", { name: "Hapus" }).click();
    await expect(page.getByText("Gagal menyimpan. Coba lagi.")).toBeVisible();
    await expect(page.getByRole("tab", { name: "Semua tugas" })).toBeVisible();
    await expect(page.getByText("PT Customer 1")).toBeVisible();
  });

  test("autocomplete customer memuat riwayat unik terurut", async ({ page, request }) => {
    await reset(request, { tasks: [task(1, { customer: "PT Zeta" }), task(2, { customer: "PT Alfa" }), task(3, { customer: "PT Zeta" })] });
    await loginOk(page, EMAIL.spv1);
    await expect.poll(() => page.locator("#customers option").evaluateAll((o) => o.map((e) => (e as HTMLOptionElement).value))).toEqual(["PT Alfa", "PT Zeta"]);
  });

  test("filter tanggal & status berlaku untuk daftar SPV", async ({ page, request }) => {
    await reset(request, { tasks: [task(1, { status: "approved" }), task(2, { status: "pending" }), task(3, { status: "rejected" })] });
    await loginOk(page, EMAIL.spv1);
    await openTab(page, "Semua tugas");
    await expect(page.getByRole("listitem")).toHaveCount(3);
    await page.getByLabel("Semua status").selectOption("rejected");
    await expect(page.getByRole("listitem")).toHaveCount(1);
    await page.getByLabel("Semua status").selectOption("");
    await page.getByLabel("Dari tanggal").fill("2026-12-12");
    await expect(page.getByRole("listitem")).toHaveCount(2);
    await page.getByLabel("Sampai tanggal").fill("2026-12-12");
    await expect(page.getByRole("listitem")).toHaveCount(1);
    await page.getByRole("button", { name: "Atur ulang filter" }).click();
    await expect(page.getByRole("listitem")).toHaveCount(3);
  });
});
