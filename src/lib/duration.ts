import type { Task } from "@/lib/supabase";

const toMin = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
};

export const taskMinutes = (x: Pick<Task, "start_time" | "end_time">) => toMin(x.end_time) - toMin(x.start_time);

export const sumMinutes = (rows: Pick<Task, "start_time" | "end_time">[]) => rows.reduce((n, x) => n + taskMinutes(x), 0);

/** 150 -> "2 j 30 m" (id) / "2h 30m" (en). */
export function fmtMinutes(min: number, lang: "id" | "en") {
  const h = Math.floor(min / 60);
  const m = min % 60;
  const [H, M] = lang === "id" ? ["j", "m"] : ["h", "m"];
  if (h && m) return lang === "id" ? `${h} ${H} ${m} ${M}` : `${h}${H} ${m}${M}`;
  if (h) return lang === "id" ? `${h} ${H}` : `${h}${H}`;
  return lang === "id" ? `${m} ${M}` : `${m}${M}`;
}
