"use client";
import { useT } from "@/lib/i18n";
import type { Status } from "@/lib/supabase";

export type Filters = { from: string; to: string; status: "" | Status; owner: string };
export const noFilters: Filters = { from: "", to: "", status: "", owner: "" };

export function Select({ label, value, onChange, children }: { label: string; value: string; onChange: (v: string) => void; children: React.ReactNode }) {
  return (
    <div className="relative">
      <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} className="input appearance-none pr-12">
        {children}
      </select>
      <svg className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-muted" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="m6 9 6 6 6-6" />
      </svg>
    </div>
  );
}

export default function FilterBar({
  value,
  onChange,
  owners,
  onExport,
  canExport,
}: {
  value: Filters;
  onChange: (f: Filters) => void;
  owners?: [string, string][];
  onExport?: (kind: "csv" | "xlsx") => void;
  canExport?: boolean;
}) {
  const { t } = useT();
  const set = (k: keyof Filters) => (v: string) => onChange({ ...value, [k]: v });
  const dirty = JSON.stringify(value) !== JSON.stringify(noFilters);
  return (
    <section aria-label="Filter" className="card flex flex-col gap-3">
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label htmlFor="f-from" className="label">{t("filterFrom")}</label>
          <input id="f-from" type="date" value={value.from} max={value.to || undefined} onChange={(e) => set("from")(e.target.value)} className="input" />
        </div>
        <div>
          <label htmlFor="f-to" className="label">{t("filterTo")}</label>
          <input id="f-to" type="date" value={value.to} min={value.from || undefined} onChange={(e) => set("to")(e.target.value)} className="input" />
        </div>
      </div>
      <div className={`grid gap-3 ${owners ? "sm:grid-cols-2" : ""}`}>
        {owners && (
          <Select label={t("filterAll")} value={value.owner} onChange={set("owner")}>
            <option value="">{t("filterAll")}</option>
            {owners.map(([id, name]) => (
              <option key={id} value={id}>{name}</option>
            ))}
          </Select>
        )}
        <Select label={t("filterStatus")} value={value.status} onChange={set("status")}>
          <option value="">{t("filterStatus")}</option>
          <option value="pending">{t("pending")}</option>
          <option value="approved">{t("approved")}</option>
          <option value="rejected">{t("rejected")}</option>
        </Select>
      </div>
      {(dirty || onExport) && (
      <div className="flex flex-wrap gap-2">
        {dirty && (
          <button type="button" className="btn btn-ghost w-full" onClick={() => onChange(noFilters)}>{t("resetFilter")}</button>
        )}
        {onExport && (
          <>
            <button type="button" className="btn btn-accent flex-1 px-3" disabled={!canExport} onClick={() => onExport("csv")}>{t("exportCsv")}</button>
            <button type="button" className="btn btn-accent flex-1 px-3" disabled={!canExport} onClick={() => onExport("xlsx")}>{t("exportExcel")}</button>
          </>
        )}
      </div>
      )}
    </section>
  );
}

export function applyFilters<T extends { task_date: string; status: Status; user_id: string }>(rows: T[], f: Filters) {
  return rows.filter(
    (x) => (!f.from || x.task_date >= f.from) && (!f.to || x.task_date <= f.to) && (!f.status || x.status === f.status) && (!f.owner || x.user_id === f.owner),
  );
}
