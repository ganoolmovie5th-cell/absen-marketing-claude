import { expect, type APIRequestContext, type Page } from "@playwright/test";

export const FAKE = "http://localhost:54321";
export const PW = "Password1234";
export const STRONG = "Kopi-Susu-2026!";
export const EMAIL = { lead: "sahara@toyo.co.id", spv1: "lucyana@toyo.co.id", spv2: "widia@toyo.co.id" };

export type FakeTask = Record<string, unknown>;
export const task = (n: number, over: FakeTask = {}): FakeTask => ({
  id: `t${n}`,
  user_id: "00000000-0000-4000-8000-000000000002",
  task_date: `2026-12-${String(10 + n).padStart(2, "0")}`,
  start_time: "09:00:00",
  end_time: "10:30:00",
  description: `Pekerjaan ${n}`,
  customer: `PT Customer ${n}`,
  photo_path: null,
  status: "pending",
  lead_note: null,
  ...over,
});

export async function reset(request: APIRequestContext, seed: { users?: unknown[]; tasks?: FakeTask[]; objects?: string[] } = {}) {
  await request.post(`${FAKE}/__reset`, { data: seed });
}
export const state = async (request: APIRequestContext) => (await request.get(`${FAKE}/__state`)).json();
export const failNext = (request: APIRequestContext, map: Record<string, number>) => request.post(`${FAKE}/__fail`, { data: map });

export async function loginAs(page: Page, email: string, password = PW) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Kata sandi", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Masuk" }).click();
}
export async function loginOk(page: Page, email: string, password = PW) {
  await loginAs(page, email, password);
  await expect(page.getByLabel("Menu akun")).toBeVisible();
}
export const openTab = (page: Page, name: string | RegExp) => page.getByRole("tab", { name }).click();
export const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");
export const fillTask = async (page: Page, v: { start?: string; end?: string; job?: string; customer?: string } = {}) => {
  await page.getByLabel("Jam mulai").fill(v.start ?? "08:15");
  await page.getByLabel("Jam selesai").fill(v.end ?? "09:45");
  await page.getByLabel("Pekerjaan").fill(v.job ?? "Follow up penawaran");
  await page.getByLabel("Customer yang dikunjungi").fill(v.customer ?? "PT Sentosa");
};
