"use client";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import AccountMenu from "@/components/AccountMenu";
import FilterBar, { applyFilters, noFilters, type Filters } from "@/components/FilterBar";
import LangSwitch from "@/components/LangSwitch";
import Logo from "@/components/Logo";
import TaskCard from "@/components/TaskCard";
import TaskForm from "@/components/TaskForm";
import ThemeToggle from "@/components/ThemeToggle";
import { download, tasksToCsv } from "@/lib/csv";
import { useT } from "@/lib/i18n";
import { hasConfig, supabase, type Profile, type Task } from "@/lib/supabase";

type Tab = "mine" | "review" | "all";

export default function App() {
  const { t } = useT();
  const router = useRouter();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [error, setError] = useState("");
  const [tasks, setTasks] = useState<Task[]>([]);
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [tab, setTab] = useState<Tab>("mine");
  const [filters, setFilters] = useState<Filters>(noFilters);
  const [editing, setEditing] = useState<Task | null>(null);
  const [rejecting, setRejecting] = useState<string | null>(null);

  const load = useCallback(async () => {
    const { data } = await supabase()
      .from("tasks")
      .select("*, profiles(name)")
      .order("task_date", { ascending: false })
      .order("start_time", { ascending: false });
    const rows = (data ?? []) as Task[];
    setTasks(rows);
    const paths = rows.map((r) => r.photo_path).filter((p): p is string => !!p);
    if (paths.length) {
      const { data: signed } = await supabase().storage.from("task-photos").createSignedUrls(paths, 3600);
      setUrls(Object.fromEntries((signed ?? []).flatMap((s: { path: string | null; signedUrl: string }) => (s.path ? [[s.path, s.signedUrl]] : []))));
    }
  }, []);

  useEffect(() => {
    (async () => {
      if (!hasConfig) return setError(t("configMissing"));
      const { data } = await supabase().auth.getSession();
      if (!data.session) return router.replace("/login");
      const { data: p } = await supabase().from("profiles").select("*").eq("id", data.session.user.id).maybeSingle();
      if (!p) return setError(t("noProfile"));
      if (p.must_change_password) return router.replace("/password?force=1");
      setProfile(p as Profile);
      load();
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function review(id: string, status: "approved" | "rejected", note?: string) {
    await supabase().from("tasks").update({ status, lead_note: note ?? null }).eq("id", id);
    setRejecting(null);
    load();
  }

  async function remove(x: Task) {
    if (!window.confirm(t("confirmDelete"))) return;
    const { error } = await supabase().from("tasks").delete().eq("id", x.id);
    if (error) return setError(t("errGeneric"));
    if (x.photo_path) await supabase().storage.from("task-photos").remove([x.photo_path]);
    load();
  }

  function exportRows(rows: Task[]) {
    const head = [t("date"), t("person"), t("start"), t("end"), t("hours"), t("customer"), t("job"), t("status"), t("note"), t("photo")];
    download(`rekap-tugas-${new Date().toISOString().slice(0, 10)}.csv`, tasksToCsv(rows, head, (st) => t(st)));
  }

  async function logout() {
    await supabase().auth.signOut();
    router.replace("/login");
  }

  if (error)
    return (
      <main className="mx-auto max-w-112 p-6 text-center">
        <p role="alert" className="font-semibold text-error">{error}</p>
        {hasConfig && <button className="btn btn-ghost mt-4" onClick={logout}>{t("logout")}</button>}
      </main>
    );
  if (!profile) return <main className="p-6 text-center text-muted">{t("loading")}</main>;

  const isLead = profile.role === "lead";
  const tabs: Tab[] = isLead ? ["mine", "review", "all"] : ["mine"];
  const mine = tasks.filter((x) => x.user_id === profile.id);
  const others = tasks.filter((x) => x.user_id !== profile.id);
  const pending = others.filter((x) => x.status === "pending");
  const owners = [...new Map(others.map((x) => [x.user_id, x.profiles?.name ?? ""])).entries()];
  const all = applyFilters(tasks, filters);
  const mineShown = applyFilters(mine, { ...filters, owner: "" });
  const customers = [...new Set(tasks.map((x) => x.customer))].sort((a, b) => a.localeCompare(b));
  const tabLabel = { mine: t("tabMine"), review: `${t("tabReview")} (${pending.length})`, all: t("tabAll") };

  return (
    <>
      <header className="sticky top-0 z-10 border-b border-outline bg-header text-on-header">
        <div className="mx-auto flex max-w-160 items-center gap-2 p-3">
          <Logo size={40} onDark />
          <p className="hidden flex-1 truncate font-semibold sm:block">{t("appName")}</p>
          <div className="ml-auto flex items-center gap-2">
            <LangSwitch variant="header" />
            <ThemeToggle variant="header" />
            <AccountMenu name={profile.name} role={isLead ? t("roleLead") : t("roleSpv")} isLead={isLead} onLogout={logout} />
          </div>
        </div>
      </header>

      <main className="mx-auto flex max-w-160 flex-col gap-4 p-4">
        {tabs.length > 1 && (
          <div role="tablist" className="flex gap-1 overflow-x-auto border-b border-outline">
            {tabs.map((k) => (
              <button
                key={k}
                role="tab"
                aria-selected={tab === k}
                onClick={() => setTab(k)}
                className={`h-11 shrink-0 border-b-4 px-3 text-[13px] font-semibold ${
                  tab === k ? "border-accent text-primary" : "border-transparent text-muted"
                }`}
              >
                {tabLabel[k]}
              </button>
            ))}
          </div>
        )}

        {tab === "mine" && (
          <>
            {editing ? (
              <TaskForm
                key={editing.id}
                profile={profile}
                customers={customers}
                editing={editing}
                existingUrl={editing.photo_path ? urls[editing.photo_path] : undefined}
                onCancel={() => setEditing(null)}
                onDone={() => {
                  setEditing(null);
                  load();
                }}
              />
            ) : (
              <TaskForm profile={profile} customers={customers} onDone={load} />
            )}
            <FilterBar value={filters} onChange={setFilters} onExport={() => exportRows(mineShown)} canExport={mineShown.length > 0} />
            <List empty={t("empty")}>
              {mineShown.map((x) => (
                <TaskCard key={x.id} task={x} url={x.photo_path ? urls[x.photo_path] : undefined}>
                  {(isLead || x.status !== "approved") && (
                    <div className="flex gap-2">
                      <button
                        className="btn btn-ghost"
                        onClick={() => {
                          setEditing(x);
                          window.scrollTo({ top: 0, behavior: "smooth" });
                        }}
                      >
                        {t("edit")}
                      </button>
                      <button className="btn btn-ghost text-error" onClick={() => remove(x)}>{t("delete")}</button>
                    </div>
                  )}
                </TaskCard>
              ))}
            </List>
          </>
        )}

        {tab === "review" && (
          <List empty={t("emptyReview")}>
            {pending.map((x) => (
              <TaskCard key={x.id} task={x} url={x.photo_path ? urls[x.photo_path] : undefined} showOwner>
                {rejecting === x.id ? (
                  <form
                    className="flex flex-col gap-2"
                    onSubmit={(e) => {
                      e.preventDefault();
                      const note = String(new FormData(e.currentTarget).get("note")).trim();
                      if (note) review(x.id, "rejected", note);
                    }}
                  >
                    <label htmlFor={`note-${x.id}`} className="label">{t("rejectNote")}</label>
                    <textarea id={`note-${x.id}`} name="note" rows={2} required className="input" />
                    <div className="flex gap-2">
                      <button type="button" className="btn btn-ghost" onClick={() => setRejecting(null)}>{t("cancel")}</button>
                      <button className="btn btn-danger flex-1">{t("confirmReject")}</button>
                    </div>
                  </form>
                ) : (
                  <div className="flex gap-2">
                    <button className="btn btn-danger flex-1" onClick={() => setRejecting(x.id)}>{t("reject")}</button>
                    <button className="btn btn-accent flex-1" onClick={() => review(x.id, "approved")}>{t("approve")}</button>
                  </div>
                )}
              </TaskCard>
            ))}
          </List>
        )}

        {tab === "all" && (
          <>
            <FilterBar value={filters} onChange={setFilters} owners={owners} onExport={() => exportRows(all)} canExport={all.length > 0} />
            <List empty={t("empty")}>
              {all.map((x) => (
                <TaskCard key={x.id} task={x} url={x.photo_path ? urls[x.photo_path] : undefined} showOwner />
              ))}
            </List>
          </>
        )}
      </main>
    </>
  );
}

function List({ children, empty }: { children: React.ReactNode[]; empty: string }) {
  return children.length ? (
    <ul className="flex flex-col gap-3">{children}</ul>
  ) : (
    <p className="py-6 text-center text-muted">{empty}</p>
  );
}
