"use client";
import Logo from "@/components/Logo";
import ThemeToggle from "@/components/ThemeToggle";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import LangSwitch from "@/components/LangSwitch";
import TaskCard from "@/components/TaskCard";
import TaskForm from "@/components/TaskForm";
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
  const [owner, setOwner] = useState("");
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
  const all = owner ? tasks.filter((x) => x.user_id === owner) : tasks;
  const tabLabel = { mine: t("tabMine"), review: `${t("tabReview")} (${pending.length})`, all: t("tabAll") };

  return (
    <>
      <header className="sticky top-0 z-10 border-b border-outline bg-header text-on-header">
        <div className="mx-auto flex max-w-160 items-center gap-2 p-3">
          <Logo size={40} onDark />
          <details className="group relative min-w-0 flex-1">
            <summary className="flex min-h-10 cursor-pointer list-none flex-col justify-center rounded-sm px-1 hover:bg-on-header/15 [&::-webkit-details-marker]:hidden">
              <span className="truncate text-[13px] font-semibold">{profile.name} ▾</span>
              <span className="text-[13px] opacity-80">{isLead ? t("roleLead") : t("roleSpv")}</span>
            </summary>
            <div className="absolute left-0 top-12 z-20 flex min-w-48 flex-col rounded-md border border-outline bg-surface-card p-1 text-on-surface">
              <Link href="/password" className="rounded-sm px-3 py-2.5 text-[13px] font-semibold hover:bg-outline/40">
                {t("changePassword")}
              </Link>
              <button onClick={logout} className="rounded-sm px-3 py-2.5 text-left text-[13px] font-semibold hover:bg-outline/40">
                {t("logout")}
              </button>
            </div>
          </details>
          <LangSwitch variant="header" />
          <ThemeToggle variant="header" />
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
                editing={editing}
                existingUrl={editing.photo_path ? urls[editing.photo_path] : undefined}
                onCancel={() => setEditing(null)}
                onDone={() => {
                  setEditing(null);
                  load();
                }}
              />
            ) : (
              <TaskForm profile={profile} onDone={load} />
            )}
            <List empty={t("empty")}>
              {mine.map((x) => (
                <TaskCard key={x.id} task={x} url={x.photo_path ? urls[x.photo_path] : undefined}>
                  {!isLead && x.status !== "approved" && (
                    <button
                      className="btn btn-ghost self-start"
                      onClick={() => {
                        setEditing(x);
                        window.scrollTo({ top: 0, behavior: "smooth" });
                      }}
                    >
                      {t("edit")}
                    </button>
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
            <select aria-label={t("filterAll")} value={owner} onChange={(e) => setOwner(e.target.value)} className="input">
              <option value="">{t("filterAll")}</option>
              {owners.map(([id, name]) => (
                <option key={id} value={id}>{name}</option>
              ))}
            </select>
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
