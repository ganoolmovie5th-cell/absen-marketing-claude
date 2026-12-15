"use client";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import AccountMenu from "@/components/AccountMenu";
import FilterBar, { applyFilters, noFilters, type Filters } from "@/components/FilterBar";
import HoursSummary from "@/components/HoursSummary";
import LangSwitch from "@/components/LangSwitch";
import Logo from "@/components/Logo";
import TaskCard from "@/components/TaskCard";
import TaskForm from "@/components/TaskForm";
import ThemeToggle from "@/components/ThemeToggle";
import { download, taskSheet, toCsv, toXlsx } from "@/lib/export";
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
  const [loaded, setLoaded] = useState(false);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);

  const notify = useCallback((ok: boolean, text: string) => {
    setNotice({ ok, text });
    setTimeout(() => setNotice((n) => (n?.text === text ? null : n)), ok ? 5000 : 8000);
  }, []);

  const load = useCallback(async () => {
    const { data, error } = await supabase()
      .from("tasks")
      .select("*, profiles(name)")
      .order("task_date", { ascending: false })
      .order("start_time", { ascending: false });
    if (error) {
      // Expired or invalid session: go back to login instead of showing an empty list.
      if (error.code === "PGRST301" || /jwt/i.test(error.message)) {
        await supabase().auth.signOut();
        return router.replace("/login");
      }
      setLoaded(true);
      return notify(false, t("errLoad"));
    }
    const rows = (data ?? []) as Task[];
    setTasks(rows);
    setLoaded(true);
    const paths = rows.map((r) => r.photo_path).filter((p): p is string => !!p);
    if (paths.length) {
      const { data: signed } = await supabase().storage.from("task-photos").createSignedUrls(paths, 3600);
      setUrls(Object.fromEntries((signed ?? []).flatMap((s: { path: string | null; signedUrl: string }) => (s.path ? [[s.path, s.signedUrl]] : []))));
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    (async () => {
      if (!hasConfig) return setError(t("configMissing"));
      const { data } = await supabase().auth.getSession();
      if (!data.session) return router.replace("/login");
      const { data: p, error: pe } = await supabase().from("profiles").select("*").eq("id", data.session.user.id).maybeSingle();
      if (pe) {
        if (pe.code === "PGRST301" || /jwt/i.test(pe.message)) {
          await supabase().auth.signOut();
          return router.replace("/login");
        }
        return setError(t("errLoad"));
      }
      if (!p) return setError(t("noProfile"));
      if (p.must_change_password) return router.replace("/password?force=1");
      setProfile(p as Profile);
      load();
    })();
    // Signed out in another tab (or session ended): leave the app.
    let stop = () => {};
    if (hasConfig) {
      const { data: sub } = supabase().auth.onAuthStateChange((event: string) => {
        if (event === "SIGNED_OUT") router.replace("/login");
      });
      stop = () => sub.subscription.unsubscribe();
    }
    return stop;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function review(id: string, status: "approved" | "rejected", note?: string) {
    const { error } = await supabase().from("tasks").update({ status, lead_note: note ?? null }).eq("id", id);
    setRejecting(null);
    if (error) notify(false, t("errGeneric"));
    else notify(true, t(status === "approved" ? "taskApproved" : "taskRejected"));
    load();
  }

  async function remove(x: Task) {
    if (!window.confirm(t("confirmDelete"))) return;
    const { error } = await supabase().from("tasks").delete().eq("id", x.id);
    if (error) return notify(false, t("errGeneric"));
    if (x.photo_path) await supabase().storage.from("task-photos").remove([x.photo_path]);
    notify(true, t("taskDeleted"));
    load();
  }

  async function exportRows(rows: Task[], kind: "csv" | "xlsx") {
    const head = [t("date"), t("person"), t("start"), t("end"), t("hours"), t("customer"), t("job"), t("status"), t("note"), t("photoCol")];
    const sheet = taskSheet(rows, head, (st) => t(st));
    const name = `rekap-tugas-${new Date().toLocaleDateString("sv-SE")}`;
    if (kind === "csv") return download(`${name}.csv`, toCsv(sheet), "text/csv;charset=utf-8");
    download(`${name}.xlsx`, (await toXlsx(sheet)) as BlobPart, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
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
  const tabs: Tab[] = isLead ? ["mine", "review", "all"] : ["mine", "all"];
  const others = tasks.filter((x) => x.user_id !== profile.id);
  const pending = others.filter((x) => x.status === "pending");
  const owners = [...new Map(others.map((x) => [x.user_id, x.profiles?.name ?? ""])).entries()];
  const all = applyFilters(tasks, filters);
  const customers = [...new Set(tasks.map((x) => x.customer))].sort((a, b) => a.localeCompare(b));
  const tabLabel = { mine: t("tabMine"), review: `${t("tabReview")} (${pending.length})`, all: t("tabAll") };

  return (
    <>
      <header className="sticky top-0 z-10 border-b border-outline bg-header pt-[env(safe-area-inset-top)] text-on-header">
        <div className="mx-auto flex max-w-160 items-center gap-2 p-3">
          <Logo size={40} onDark priority />
          <div className="ml-auto flex items-center gap-2">
            <LangSwitch variant="header" />
            <ThemeToggle variant="header" />
            <AccountMenu name={profile.name} role={isLead ? t("roleLead") : t("roleSpv")} isLead={isLead} onLogout={logout} />
          </div>
        </div>
      </header>

      <main className="mx-auto flex max-w-160 flex-col gap-4 p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
        {notice && (
          // Fixed to the bottom of the screen so it is seen even when the submit button was far down a long form.
          <p
            role={notice.ok ? "status" : "alert"}
            className={`fixed inset-x-4 bottom-[max(1rem,env(safe-area-inset-bottom))] z-30 mx-auto max-w-160 rounded-md border p-3 text-[13px] font-semibold shadow-lg ${
              notice.ok ? "border-on-success/30 bg-success-bg text-on-success" : "border-on-danger/30 bg-danger-bg text-on-danger"
            }`}
          >
            {notice.text}
          </p>
        )}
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
                  notify(true, t(isLead ? "changesSaved" : "taskUpdated"));
                  load();
                }}
              />
            ) : (
              <TaskForm
                profile={profile}
                customers={customers}
                onDone={() => {
                  notify(true, t(isLead ? "taskSaved" : "taskSent"));
                  load();
                }}
              />
            )}
          </>
        )}

        {tab === "review" && (
          <List empty={t("emptyReview")} loading={!loaded}>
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
            <FilterBar
              value={filters}
              onChange={setFilters}
              owners={isLead ? owners : undefined}
              onExport={isLead ? (kind) => exportRows(all, kind) : undefined}
              canExport={all.length > 0}
            />
            {loaded && <HoursSummary rows={all} byPerson={isLead} />}
            <List empty={t("empty")} loading={!loaded}>
              {all.map((x) => (
                <TaskCard key={x.id} task={x} url={x.photo_path ? urls[x.photo_path] : undefined} showOwner={isLead}>
                  {x.user_id === profile.id && (isLead || x.status !== "approved") && (
                    <div className="flex gap-2">
                      <button
                        className="btn btn-ghost"
                        onClick={() => {
                          setEditing(x);
                          setTab("mine");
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
      </main>
    </>
  );
}

function List({ children, empty, loading = false }: { children: React.ReactNode[]; empty: string; loading?: boolean }) {
  const { t } = useT();
  if (loading) return <p className="py-6 text-center text-muted">{t("loading")}</p>;
  return children.length ? (
    <ul className="flex flex-col gap-3">{children}</ul>
  ) : (
    <p className="py-6 text-center text-muted">{empty}</p>
  );
}
