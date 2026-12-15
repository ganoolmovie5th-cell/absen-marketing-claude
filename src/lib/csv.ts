import type { Task } from "@/lib/supabase";

// ';' + "sep=;" so Excel opens it in columns under any regional setting. BOM keeps UTF-8 accents intact.
const cell = (v: string | number) => {
  let s = String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`; // block spreadsheet formula injection
  return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

const minutes = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
};

export function tasksToCsv(tasks: Task[], head: string[], statusLabel: (s: Task["status"]) => string) {
  const rows = tasks.map((x) => [
    x.task_date,
    x.profiles?.name ?? "",
    x.start_time.slice(0, 5),
    x.end_time.slice(0, 5),
    ((minutes(x.end_time) - minutes(x.start_time)) / 60).toFixed(2),
    x.customer,
    x.description,
    statusLabel(x.status),
    x.lead_note ?? "",
    x.photo_path ? "1" : "0",
  ]);
  return "\uFEFFsep=;\r\n" + [head, ...rows].map((r) => r.map(cell).join(";")).join("\r\n");
}

export function download(name: string, csv: string) {
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const a = Object.assign(document.createElement("a"), { href: url, download: name });
  a.click();
  URL.revokeObjectURL(url);
}
