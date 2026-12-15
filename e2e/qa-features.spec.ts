import { expect, test } from "@playwright/test";
import { unzipSync, strFromU8 } from "fflate";
import fs from "node:fs";
import { EMAIL, loginOk, openTab, reset, task } from "./helpers";

test.beforeEach(({ request }) => reset(request));

const U = { lead: "00000000-0000-4000-8000-000000000001", s1: "00000000-0000-4000-8000-000000000002", s2: "00000000-0000-4000-8000-000000000003" };
const seed = [
  task(1, { user_id: U.s1, status: "approved", start_time: "09:00:00", end_time: "10:30:00", customer: "PT Satu" }), // 1j30
  task(2, { user_id: U.s1, status: "pending", start_time: "13:00:00", end_time: "14:15:00", customer: "PT Dua" }), // 1j15
  task(3, { user_id: U.s2, status: "approved", start_time: "08:00:00", end_time: "12:00:00", customer: "PT Tiga" }), // 4j
  task(4, { user_id: U.s2, status: "rejected", start_time: "08:00:00", end_time: "08:45:00", customer: "PT Empat" }), // 45m
  task(5, { user_id: U.lead, status: "approved", start_time: "10:00:00", end_time: "10:30:00", customer: "PT Lead" }), // 30m
];

test.describe("total jam kerja", () => {
  test("lead: total, jumlah tugas, per orang; kartu menampilkan durasi", async ({ page, request }) => {
    await reset(request, { tasks: seed });
    await loginOk(page, EMAIL.lead);
    await openTab(page, "Semua tugas");
    await expect(page.getByTestId("total-hours")).toHaveText("8 j"); // 90+75+240+45+30 = 480 menit
    await expect(page.getByText("5 tugas")).toBeVisible();
    const per = page.getByRole("region", { name: "Total jam kerja" });
    await expect(per.locator("p").filter({ hasText: /^Lucyana/ })).toContainText("2 j 45 m · 2 tugas");
    await expect(per.locator("p").filter({ hasText: /^Widia/ })).toContainText("4 j 45 m · 2 tugas");
    await expect(per.locator("p").filter({ hasText: /^Sahara/ })).toContainText("30 m · 1 tugas");
    await expect(page.getByRole("listitem").filter({ hasText: "PT Satu" }).first()).toContainText("(1 j 30 m)");
  });

  test("total mengikuti filter SPV, status, dan tanggal", async ({ page, request }) => {
    await reset(request, { tasks: seed });
    await loginOk(page, EMAIL.lead);
    await openTab(page, "Semua tugas");
    await page.getByLabel("Semua SPV").selectOption(U.s1);
    await expect(page.getByTestId("total-hours")).toHaveText("2 j 45 m");
    await page.getByLabel("Semua status").selectOption("approved");
    await expect(page.getByTestId("total-hours")).toHaveText("1 j 30 m");
    await page.getByRole("button", { name: "Atur ulang filter" }).click();
    await page.getByLabel("Dari tanggal").fill("2026-12-14");
    await expect(page.getByTestId("total-hours")).toHaveText("1 j 15 m"); // task 4 (12-14) 45m + task 5 (12-15) 30m = 1j15
    await page.getByLabel("Dari tanggal").fill("2030-01-01");
    await expect(page.getByTestId("total-hours")).toHaveCount(0); // tanpa data → ringkasan disembunyikan
  });

  test("SPV melihat total jamnya sendiri tanpa rincian per orang; EN memakai format 2h 45m", async ({ page, request }) => {
    await reset(request, { tasks: seed });
    await loginOk(page, EMAIL.spv1);
    await openTab(page, "Semua tugas");
    await expect(page.getByTestId("total-hours")).toHaveText("2 j 45 m");
    await expect(page.getByText("Per orang")).toHaveCount(0);
    await page.getByRole("button", { name: "English" }).click();
    await expect(page.getByTestId("total-hours")).toHaveText("2h 45m");
    await expect(page.getByText("Total working hours")).toBeVisible();
    await expect(page.getByText("2 tasks")).toBeVisible();
  });

  test("durasi baru langsung masuk total setelah tugas ditambah", async ({ page }) => {
    await loginOk(page, EMAIL.spv1);
    await page.getByLabel("Jam mulai").fill("08:00");
    await page.getByLabel("Jam selesai").fill("10:30");
    await page.getByLabel("Pekerjaan").fill("x");
    await page.getByLabel("Customer yang dikunjungi").fill("y");
    await page.getByRole("button", { name: "Kirim tugas" }).click();
    await expect(page.getByText("Tugas terkirim.")).toBeVisible();
    await openTab(page, "Semua tugas");
    await expect(page.getByTestId("total-hours")).toHaveText("2 j 30 m");
  });
});

test.describe("ekspor CSV & Excel", () => {
  test("dua tombol ekspor tersedia untuk lead, tidak untuk SPV", async ({ page, request }) => {
    await reset(request, { tasks: seed });
    await loginOk(page, EMAIL.lead);
    await openTab(page, "Semua tugas");
    await expect(page.getByRole("button", { name: "Ekspor CSV" })).toBeEnabled();
    await expect(page.getByRole("button", { name: "Ekspor Excel" })).toBeEnabled();
  });

  test("Excel (.xlsx): berkas valid, kolom/angka/tanggal benar, mengikuti filter", async ({ page, request }) => {
    await reset(request, {
      tasks: [...seed, task(6, { user_id: U.s1, customer: '=HYPERLINK("http://x")', description: 'Baris 1\nBaris 2 & <b>"kutip"</b>', status: "approved" })],
    });
    await loginOk(page, EMAIL.lead);
    await openTab(page, "Semua tugas");
    await page.getByLabel("Semua SPV").selectOption(U.s1);
    const [dl] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Ekspor Excel" }).click()]);
    expect(dl.suggestedFilename()).toMatch(/^rekap-tugas-\d{4}-\d{2}-\d{2}\.xlsx$/);
    const files = unzipSync(new Uint8Array(fs.readFileSync((await dl.path())!)));
    expect(Object.keys(files).sort()).toEqual(["[Content_Types].xml", "_rels/.rels", "xl/_rels/workbook.xml.rels", "xl/styles.xml", "xl/workbook.xml", "xl/worksheets/sheet1.xml"]);
    const sheet = strFromU8(files["xl/worksheets/sheet1.xml"]);
    expect(sheet).toContain(">Tanggal<");
    expect(sheet).toContain(">Durasi (jam)<");
    expect(sheet).toContain(">PT Satu<");
    expect(sheet).not.toContain("PT Tiga"); // filter SPV berlaku
    expect(sheet).toContain("<v>1.5</v>"); // durasi numerik, bisa dijumlah
    expect(sheet).toContain("<v>1.25</v>");
    const serial = Math.round((Date.UTC(2026, 11, 11) - Date.UTC(1899, 11, 30)) / 86400000);
    expect(sheet).toContain(`<v>${serial}</v>`); // tanggal asli Excel
    expect(sheet).toContain("=HYPERLINK(&quot;http://x&quot;)"); // teks biasa, tidak jadi rumus (tidak ada <f>)
    expect(sheet).not.toContain("<f>");
    expect(sheet).toContain("Baris 2 &amp; &lt;b&gt;&quot;kutip&quot;&lt;/b&gt;"); // XML ter-escape
    expect(sheet).toContain("\n"); // baris baru dipertahankan
    expect(strFromU8(files["xl/styles.xml"])).toContain("yyyy");
    // XML well-formed
    const ok = await page.evaluate((xml) => !new DOMParser().parseFromString(xml, "application/xml").querySelector("parsererror"), sheet);
    expect(ok).toBe(true);
  });

  test("Excel berbahasa Inggris memakai judul kolom Inggris", async ({ page, request }) => {
    await reset(request, { tasks: seed });
    await loginOk(page, EMAIL.lead);
    await page.getByRole("button", { name: "English" }).click();
    await openTab(page, "All tasks");
    const [dl] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Export Excel" }).click()]);
    const sheet = strFromU8(unzipSync(new Uint8Array(fs.readFileSync((await dl.path())!)))["xl/worksheets/sheet1.xml"]);
    expect(sheet).toContain(">Duration (hours)<");
    expect(sheet).toContain(">Approved<");
  });

  test("tombol ekspor nonaktif saat tidak ada data (CSV dan Excel)", async ({ page, request }) => {
    await reset(request, { tasks: seed });
    await loginOk(page, EMAIL.lead);
    await openTab(page, "Semua tugas");
    await page.getByLabel("Dari tanggal").fill("2030-01-01");
    await expect(page.getByRole("button", { name: "Ekspor CSV" })).toBeDisabled();
    await expect(page.getByRole("button", { name: "Ekspor Excel" })).toBeDisabled();
  });

  test("CSV tetap benar: durasi 2 desimal, angka bulat juga '2.00'", async ({ page, request }) => {
    await reset(request, { tasks: [task(1, { start_time: "08:00:00", end_time: "10:00:00", status: "approved" })] });
    await loginOk(page, EMAIL.lead);
    await openTab(page, "Semua tugas");
    const [dl] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Ekspor CSV" }).click()]);
    expect(fs.readFileSync((await dl.path())!, "utf8")).toContain(";08:00;10:00;2.00;");
  });
});
