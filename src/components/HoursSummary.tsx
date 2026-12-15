"use client";
import { fmtMinutes, sumMinutes } from "@/lib/duration";
import { useT } from "@/lib/i18n";
import type { Task } from "@/lib/supabase";

export default function HoursSummary({ rows, byPerson }: { rows: Task[]; byPerson: boolean }) {
  const { t, lang } = useT();
  if (!rows.length) return null;
  const people = new Map<string, { name: string; rows: Task[] }>();
  for (const x of rows) {
    const p = people.get(x.user_id) ?? { name: x.profiles?.name ?? "", rows: [] };
    p.rows.push(x);
    people.set(x.user_id, p);
  }
  return (
    <section aria-label={t("totalHours")} className="card flex flex-col gap-3">
      <div className="flex items-baseline justify-between gap-3">
        <div>
          <p className="text-[13px] font-semibold text-muted">{t("totalHours")}</p>
          <p data-testid="total-hours" className="text-2xl font-bold text-primary">{fmtMinutes(sumMinutes(rows), lang)}</p>
        </div>
        <p className="text-[13px] text-muted">{rows.length} {t("taskCount")}</p>
      </div>
      {byPerson && people.size > 1 && (
        <div>
          <p className="mb-1 text-[13px] font-semibold text-muted">{t("perPerson")}</p>
          <div className="flex flex-col divide-y divide-outline">
            {[...people.values()].map((p) => (
              <p key={p.name} className="flex justify-between gap-3 py-1.5 text-[13px]">
                <span className="truncate">{p.name}</span>
                <span className="shrink-0 font-semibold">{fmtMinutes(sumMinutes(p.rows), lang)} · {p.rows.length} {t("taskCount")}</span>
              </p>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
