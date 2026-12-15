import { expect, test } from "@playwright/test";
import { EMAIL, fillTask, loginOk, openTab, reset, state, task } from "./helpers";
import fs from "node:fs";

test.beforeEach(({ request }) => reset(request));

test.describe("Lead: persetujuan", () => {
  test("alur lengkap: SPV kirim → lead setujui → SPV melihat Disetujui & terkunci", async ({ browser, request }) => {
    const spv = await browser.newPage();
    await loginOk(spv, EMAIL.spv1);
    await fillTask(spv, { customer: "PT Alur Lengkap" });
    await spv.getByRole("button", { name: "Kirim tugas" }).click();
    await expect(spv.getByText("Tugas terkirim.")).toBeVisible();

    const lead = await browser.newPage();
    await loginOk(lead, EMAIL.lead);
    await openTab(lead, /Perlu disetujui \(1\)/);
    const card = lead.getByRole("listitem").filter({ hasText: "PT Alur Lengkap" });
    await expect(card).toContainText("Lucyana");
    await card.getByRole("button", { name: "Setujui" }).click();
    await expect(lead.getByText("Tugas disetujui.")).toBeVisible();
    await expect(lead.getByText("Tidak ada tugas yang perlu disetujui.")).toBeVisible();
    await expect(lead.getByRole("tab", { name: "Perlu disetujui (0)" })).toBeVisible();

    await spv.reload();
    await openTab(spv, "Semua tugas");
    const mine = spv.getByRole("listitem").filter({ hasText: "PT Alur Lengkap" });
    await expect(mine.locator(".badge-approved")).toHaveText("Disetujui");
    await expect(mine.getByRole("button", { name: "Edit" })).toHaveCount(0);
    expect((await state(request)).tasks[0].status).toBe("approved");
  });

  test("tolak wajib alasan; SPV melihat alasan, memperbaiki, lead menyetujui ulang", async ({ browser, request }) => {
    await reset(request, { tasks: [task(1, { customer: "PT Tolak" })] });
    const lead = await browser.newPage();
    await loginOk(lead, EMAIL.lead);
    await openTab(lead, /Perlu disetujui/);
    await lead.getByRole("button", { name: "Tolak", exact: true }).click();
    await lead.getByRole("button", { name: "Tolak tugas" }).click(); // alasan kosong → ditahan browser
    expect((await state(request)).tasks[0].status).toBe("pending");
    await lead.getByLabel("Alasan penolakan").fill("   ");
    await lead.getByRole("button", { name: "Tolak tugas" }).click(); // hanya spasi → ditahan
    expect((await state(request)).tasks[0].status).toBe("pending");
    await lead.getByLabel("Alasan penolakan").fill("Lengkapi foto kunjungan");
    await lead.getByRole("button", { name: "Tolak tugas" }).click();
    await expect(lead.getByText("Tugas ditolak.")).toBeVisible();

    const spv = await browser.newPage();
    await loginOk(spv, EMAIL.spv1);
    await openTab(spv, "Semua tugas");
    await expect(spv.getByText("Lengkapi foto kunjungan")).toBeVisible();
    await spv.getByRole("button", { name: "Edit" }).click();
    await spv.getByRole("button", { name: "Simpan & kirim ulang" }).click();
    await expect(spv.getByText("Perubahan disimpan")).toBeVisible();

    await lead.reload();
    await openTab(lead, /Perlu disetujui \(1\)/);
    await expect(lead.getByText("PT Tolak")).toBeVisible();
    await expect(lead.getByText("Lengkapi foto kunjungan")).toHaveCount(0); // catatan lama sudah bersih
  });

  test("Perlu disetujui hanya tugas pending milik SPV (bukan milik lead / sudah diputuskan)", async ({ page, request }) => {
    await reset(request, {
      tasks: [
        task(1, { customer: "PT Pending SPV" }),
        task(2, { status: "approved", customer: "PT Sudah Setuju" }),
        task(3, { status: "rejected", customer: "PT Sudah Tolak" }),
        task(4, { user_id: "00000000-0000-4000-8000-000000000001", status: "approved", customer: "PT Milik Lead" }),
      ],
    });
    await loginOk(page, EMAIL.lead);
    await openTab(page, /Perlu disetujui \(1\)/);
    await expect(page.getByRole("listitem")).toHaveCount(1);
    await expect(page.getByText("PT Pending SPV")).toBeVisible();
  });

  test("tugas lead sendiri: langsung disetujui, boleh edit & hapus walau sudah approved", async ({ page, request }) => {
    await loginOk(page, EMAIL.lead);
    await fillTask(page, { customer: "PT Lead Sendiri" });
    await page.getByRole("button", { name: "Simpan tugas" }).click();
    await expect(page.getByText("Tugas tersimpan.")).toBeVisible();
    expect((await state(request)).tasks[0].status).toBe("approved");
    await openTab(page, "Semua tugas");
    const card = page.getByRole("listitem").filter({ hasText: "PT Lead Sendiri" });
    await expect(card.locator(".badge-approved")).toBeVisible();
    await card.getByRole("button", { name: "Edit" }).click();
    await page.getByLabel("Pekerjaan").fill("Diubah lead");
    await page.getByRole("button", { name: "Simpan perubahan" }).click();
    await expect(page.getByText("Perubahan disimpan.", { exact: true })).toBeVisible();
    expect((await state(request)).tasks[0]).toMatchObject({ status: "approved", description: "Diubah lead" });
    await openTab(page, "Semua tugas");
    page.once("dialog", (d) => d.accept());
    await page.getByRole("button", { name: "Hapus" }).click();
    await expect(page.getByText("Tugas dihapus.")).toBeVisible();
  });

  test("lead tidak punya Edit/Hapus pada tugas SPV", async ({ page, request }) => {
    await reset(request, { tasks: [task(1)] });
    await loginOk(page, EMAIL.lead);
    await openTab(page, "Semua tugas");
    await expect(page.getByRole("button", { name: "Edit" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Hapus" })).toHaveCount(0);
  });
});

test.describe("Lead: rekap, filter, ekspor", () => {
  const seed = [
    task(1, { status: "approved", customer: "PT Alfa", user_id: "00000000-0000-4000-8000-000000000002" }),
    task(2, { status: "pending", customer: '=HYPERLINK("http://x")', user_id: "00000000-0000-4000-8000-000000000003", description: "Lihat; \"kutip\"\nbaris dua" }),
    task(3, { status: "approved", customer: "PT Gamma", user_id: "00000000-0000-4000-8000-000000000003", start_time: "13:00:00", end_time: "14:15:00" }),
    task(4, { status: "rejected", customer: "PT Delta", user_id: "00000000-0000-4000-8000-000000000002", lead_note: "ulang" }),
    task(5, { user_id: "00000000-0000-4000-8000-000000000001", status: "approved", customer: "PT Milik Lead" }),
  ];

  test("filter SPV, status, rentang tanggal, kombinasi, reset, dan hasil kosong", async ({ page, request }) => {
    await reset(request, { tasks: seed });
    await loginOk(page, EMAIL.lead);
    await openTab(page, "Semua tugas");
    const items = page.getByRole("listitem");
    await expect(items).toHaveCount(5);
    await page.getByLabel("Semua SPV").selectOption("00000000-0000-4000-8000-000000000003");
    await expect(items).toHaveCount(2);
    await page.getByLabel("Semua status").selectOption("approved");
    await expect(items).toHaveCount(1);
    await expect(page.getByText("PT Gamma")).toBeVisible();
    await page.getByLabel("Dari tanggal").fill("2026-12-14");
    await expect(page.getByText("Belum ada tugas.")).toBeVisible();
    await expect(page.getByRole("button", { name: "Ekspor CSV" })).toBeDisabled();
    await page.getByRole("button", { name: "Atur ulang filter" }).click();
    await expect(items).toHaveCount(5);
    await expect(page.getByLabel("Dari tanggal")).not.toHaveAttribute("max", /.+/);
  });

  test("rentang tanggal tidak bisa terbalik (min/max)", async ({ page, request }) => {
    await reset(request, { tasks: seed });
    await loginOk(page, EMAIL.lead);
    await openTab(page, "Semua tugas");
    await page.getByLabel("Dari tanggal").fill("2026-12-13");
    await expect(page.getByLabel("Sampai tanggal")).toHaveAttribute("min", "2026-12-13");
    await page.getByLabel("Sampai tanggal").fill("2026-12-14");
    await expect(page.getByLabel("Dari tanggal")).toHaveAttribute("max", "2026-12-14");
  });

  test("ekspor semua: BOM, sep, kolom, durasi, escape kutip/titik koma/baris baru, anti formula", async ({ page, request }) => {
    await reset(request, { tasks: seed });
    await loginOk(page, EMAIL.lead);
    await openTab(page, "Semua tugas");
    const [dl] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Ekspor CSV" }).click()]);
    expect(dl.suggestedFilename()).toMatch(/^rekap-tugas-\d{4}-\d{2}-\d{2}\.csv$/);
    const csv = fs.readFileSync((await dl.path())!, "utf8");
    expect(csv.startsWith("\uFEFFsep=;\r\n")).toBe(true);
    const lines = csv.split("\r\n");
    expect(lines[1]).toBe("Tanggal;Nama;Jam mulai;Jam selesai;Durasi (jam);Customer yang dikunjungi;Pekerjaan;Status;Catatan dari lead;Foto");
    expect(csv).toContain("2026-12-11;Lucyana;09:00;10:30;1.50;PT Alfa");
    expect(csv).toContain("2026-12-13;Widia;13:00;14:15;1.25;PT Gamma"); // 13:00–14:15 = 1.25 jam
    expect(csv).toContain("'=HYPERLINK"); // anti formula injection
    expect(csv).toContain('"Lihat; ""kutip""\nbaris dua"'); // kutip, titik koma, baris baru
    expect(csv).toContain(";Ditolak;ulang;0");
    expect(csv).toContain("PT Milik Lead");
  });

  test("ekspor per SPV hanya memuat SPV itu dan mengikuti filter lain", async ({ page, request }) => {
    await reset(request, { tasks: seed });
    await loginOk(page, EMAIL.lead);
    await openTab(page, "Semua tugas");
    await page.getByLabel("Semua SPV").selectOption("00000000-0000-4000-8000-000000000003");
    await page.getByLabel("Semua status").selectOption("approved");
    const [dl] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Ekspor CSV" }).click()]);
    const csv = fs.readFileSync((await dl.path())!, "utf8");
    expect(csv).toContain("PT Gamma");
    expect(csv).not.toContain("PT Alfa");
    expect(csv).not.toContain("HYPERLINK");
    expect(csv.trim().split("\r\n")).toHaveLength(3); // sep + header + 1 baris
  });

  test("tab bahasa Inggris: kolom ekspor ikut bahasa", async ({ page, request }) => {
    await reset(request, { tasks: seed });
    await loginOk(page, EMAIL.lead);
    await page.getByRole("button", { name: "English" }).click();
    await openTab(page, "All tasks");
    const [dl] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Export CSV" }).click()]);
    const csv = fs.readFileSync((await dl.path())!, "utf8");
    expect(csv).toContain("Date;Name;Start time;End time;Duration (hours);Customer visited;Work done;Status;Note from lead;Photo");
    expect(csv).toContain(";Approved;");
  });

  test("daftar besar tetap termuat (300 tugas) dan ekspor lengkap", async ({ page, request }) => {
    const many = Array.from({ length: 300 }, (_, i) => task(i + 1, { id: `m${i}`, task_date: `2026-${String((i % 12) + 1).padStart(2, "0")}-15`, customer: `PT ${i}`, status: "approved" }));
    await reset(request, { tasks: many });
    await loginOk(page, EMAIL.lead);
    await openTab(page, "Semua tugas");
    await expect(page.getByRole("listitem")).toHaveCount(300);
    const [dl] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Ekspor CSV" }).click()]);
    expect(fs.readFileSync((await dl.path())!, "utf8").trim().split("\r\n")).toHaveLength(302);
  });
});
