"use client";
import type { ReactNode } from "react";
import { fmtMinutes, taskMinutes } from "@/lib/duration";
import { useT } from "@/lib/i18n";
import type { Task } from "@/lib/supabase";

export default function TaskCard({
  task,
  url,
  showOwner,
  children,
}: {
  task: Task;
  url?: string;
  showOwner?: boolean;
  children?: ReactNode;
}) {
  const { t, lang } = useT();
  const date = new Date(task.task_date + "T00:00").toLocaleDateString(lang === "id" ? "id-ID" : "en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
  return (
    <li className="card flex flex-col gap-2">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="font-semibold wrap-anywhere">{task.customer}</p>
          <p className="text-[13px] text-muted">
            {date} · {task.start_time.slice(0, 5)}–{task.end_time.slice(0, 5)} <span className="whitespace-nowrap">({fmtMinutes(taskMinutes(task), lang)})</span>
            {showOwner && task.profiles ? ` · ${task.profiles.name}` : ""}
          </p>
        </div>
        <span className={`badge badge-${task.status}`}>{t(task.status)}</span>
      </div>
      <p className="whitespace-pre-wrap wrap-anywhere">{task.description}</p>
      {url && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt={t("photoAlt")} loading="lazy" className="max-h-64 w-full rounded-md object-cover" />
      )}
      {task.status === "rejected" && task.lead_note && (
        <p className="rounded-md bg-danger-bg p-3 text-[13px] text-on-danger">
          <strong>{t("note")}:</strong> <span className="wrap-anywhere">{task.lead_note}</span>
        </p>
      )}
      {children}
    </li>
  );
}
